import { execFile } from "node:child_process";
import type { ErrorCode } from "../../contracts/src/errors";
import { avdHome, discoverAvdManager } from "./avd-create";
import { listInstalledAvds } from "./avds";
import { discoverJdk, discoverSdk } from "./discovery";
import { installedSystemImages } from "./installed-images";
import { inventory } from "./adb";

export type CheckId =
  | "sdk"
  | "emulator"
  | "commandLineTools"
  | "jdk"
  | "systemImages"
  | "virtualDevices"
  | "connectedDevices"
  | "acceleration";

export interface DoctorCheck {
  id: CheckId;
  status: "ok" | "problem" | "skipped";
  /** Local paths, counts or names; never secrets. */
  detail?: string;
  /** Catalog code that explains the problem and the next step. */
  code?: ErrorCode;
}

export interface DoctorOptions {
  /** Running SDK tools is allowed only in a trusted workspace, because the SDK
   * path can come from the workspace's own local.properties. */
  runTools: boolean;
  env?: NodeJS.ProcessEnv;
}

/** `emulator -accel-check` exits non-zero when virtualization is unavailable. */
function accelerationCheck(
  emulator: string,
  signal: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve) => {
    execFile(
      emulator,
      ["-accel-check"],
      {
        signal,
        timeout: 15000,
        windowsHide: true,
        maxBuffer: 64 * 1024,
        shell: false,
      },
      (error) => resolve(!error),
    );
  });
}

export async function androidDoctor(
  root: string,
  options: DoctorOptions,
  signal: AbortSignal,
): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];
  const report = (
    id: CheckId,
    value: string | undefined,
    code: ErrorCode,
  ): void => {
    checks.push(
      value
        ? { id, status: "ok", detail: value }
        : { id, status: "problem", code },
    );
  };
  /** A failing probe becomes a finding instead of stopping the diagnosis. */
  const probe = async (
    id: CheckId,
    code: ErrorCode,
    run: () => Promise<string | undefined>,
  ) => {
    if (!options.runTools) {
      checks.push({ id, status: "skipped", code: "workspace-trust-required" });
      return;
    }
    try {
      report(id, await run(), code);
    } catch {
      signal.throwIfAborted();
      checks.push({ id, status: "problem", code });
    }
  };

  const sdk = await discoverSdk(root, options.env);
  report("sdk", sdk?.sdk, "android-sdk-missing");
  report("emulator", sdk?.emulator, "android-emulator-tool-missing");
  const manager = sdk ? await discoverAvdManager(sdk.sdk) : undefined;
  report(
    "commandLineTools",
    manager?.toolsDir,
    "android-cmdline-tools-missing",
  );
  const jdk = await discoverJdk(root, options.env);
  report("jdk", jdk?.home, "jdk-missing");
  const images = sdk ? await installedSystemImages(sdk.sdk, signal) : [];
  report(
    "systemImages",
    images.map((image) => image.packageId).join(", ") || undefined,
    "android-system-image-missing",
  );
  if (!sdk) return checks;
  if (sdk.emulator) {
    const emulator = sdk.emulator;
    await probe("virtualDevices", "avd-inventory-failed", async () => {
      const names = await listInstalledAvds(emulator, signal);
      return names.length ? names.join(", ") : `0 (${avdHome(options.env)})`;
    });
    await probe("acceleration", "emulator-acceleration-missing", async () =>
      (await accelerationCheck(emulator, signal)) ? "available" : undefined,
    );
  }
  await probe("connectedDevices", "adb-command-failed", async () => {
    const devices = await inventory(sdk.adb, signal);
    return devices.length
      ? devices.map((d) => `${d.serial}: ${d.state}`).join(", ")
      : "0";
  });
  return checks;
}
