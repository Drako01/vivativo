import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { parseAdbDevices } from "./discovery";

const execute = promisify(execFile);
export interface DeviceIdentity {
  serial: string;
  avd: string;
}
export async function adbCommand(
  adb: string,
  args: string[],
  signal: AbortSignal,
  timeout = 10000,
): Promise<string> {
  signal.throwIfAborted();
  try {
    const { stdout } = await execute(adb, args, {
      signal,
      timeout,
      windowsHide: true,
      maxBuffer: 256 * 1024,
      encoding: "utf8",
      shell: false,
    });
    return stdout.trim();
  } catch (error) {
    signal.throwIfAborted();
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") throw new Error("adb-not-found");
    if (code === "EACCES") throw new Error("adb-permission-denied");
    throw new Error("adb-command-failed");
  }
}
export async function inventory(adb: string, signal: AbortSignal) {
  const devices = parseAdbDevices(
    await adbCommand(adb, ["devices", "-l"], signal),
  );
  if (devices.length > 64) throw new Error("adb-inventory-budget-exceeded");
  const result = await Promise.all(
    devices.map(async (device) => {
      if (!device.virtual || device.state !== "device")
        return { ...device, avd: undefined };
      try {
        const response = await adbCommand(
          adb,
          ["-s", device.serial, "emu", "avd", "name"],
          signal,
        );
        const avd = response.split(/\r?\n/)[0]?.trim();
        return { ...device, avd: avd && avd !== "OK" ? avd : undefined };
      } catch {
        signal.throwIfAborted();
        return { ...device, avd: undefined };
      }
    }),
  );
  signal.throwIfAborted();
  return result;
}
export async function verifyDevice(
  adb: string,
  identity: DeviceIdentity,
  signal: AbortSignal,
) {
  const available = await inventory(adb, signal);
  if (
    !available.some(
      (d) =>
        d.virtual &&
        d.state === "device" &&
        d.serial === identity.serial &&
        d.avd === identity.avd,
    )
  ) {
    throw new Error("approved-device-not-available");
  }
}
export async function waitBoot(
  adb: string,
  identity: DeviceIdentity,
  timeoutMs: number,
  signal: AbortSignal,
) {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  while (!bounded.aborted) {
    try {
      await verifyDevice(adb, identity, bounded);
      const boot = await adbCommand(
        adb,
        ["-s", identity.serial, "shell", "getprop", "sys.boot_completed"],
        bounded,
      );
      if (boot === "1") {
        const packages = await adbCommand(
          adb,
          ["-s", identity.serial, "shell", "pm", "path", "android"],
          bounded,
        );
        if (packages.startsWith("package:")) return;
      }
    } catch {
      if (bounded.aborted) break;
    }
    await delay(750, undefined, { signal: bounded }).catch(() => undefined);
  }
  signal.throwIfAborted();
  throw new Error("android-boot-timeout");
}
