import { spawn } from "node:child_process";
import { dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { occupied } from "../../runtime/src/ports";
import { inventory, waitBoot, type DeviceIdentity } from "./adb";
import { avdNamePattern, listInstalledAvds } from "./avds";
import { startProcess, type OwnedProcess } from "../../runtime/src/process";
import { startWindowsJob } from "../../runtime/src/windows-job";
import {
  verifyWindowsHelper,
  type WindowsHelper,
} from "../../runtime/src/windows-helper";

/** Less memory and no extras, for computers under pressure. No data is wiped. */
export const LIGHT_EMULATOR_ARGS = [
  "-memory",
  "2048",
  "-no-audio",
  "-no-boot-anim",
  "-no-snapshot-save",
];

function launchFlags(avd: string, port: number, light: boolean): string[] {
  return [
    "-avd",
    avd,
    "-port",
    String(port),
    ...(light ? LIGHT_EMULATOR_ARGS : []),
  ];
}

type Device = Awaited<ReturnType<typeof inventory>>[number];

export function emulatorPorts(port: number): number[] {
  if (!Number.isInteger(port) || port < 5554 || port > 5682 || port % 2)
    throw new Error("invalid-emulator-console-port");
  return [port, port + 1];
}

export async function assertBootTarget(
  avd: string,
  port: number,
  installed: string[],
  devices: Device[],
  probe: (port: number) => Promise<boolean>,
): Promise<DeviceIdentity> {
  if (!avdNamePattern.test(avd)) throw new Error("invalid-avd-name");
  if (!installed.includes(avd)) throw new Error("avd-not-installed");
  const ports = emulatorPorts(port);
  const serial = "emulator-" + port;
  if (devices.some((d) => d.serial === serial || d.avd === avd))
    throw new Error("avd-or-serial-already-active");
  for (const candidate of ports) {
    if (await probe(candidate)) throw new Error("emulator-port-conflict");
  }
  return { avd, serial };
}

export async function waitForEmulator(
  identity: DeviceIdentity,
  query: (signal: AbortSignal) => Promise<Device[]>,
  exited: () => boolean,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    if (exited()) throw new Error("emulator-exited-before-boot");
    const devices = await query(signal);
    signal.throwIfAborted();
    const device = devices.find((d) => d.serial === identity.serial);
    if (device?.avd && device.avd !== identity.avd)
      throw new Error("emulator-identity-conflict");
    if (device?.state === "device" && device.avd === identity.avd) return;
    await delay(500, undefined, { signal });
  }
  signal.throwIfAborted();
}

// This is an explicitly external launch, not a managed process-tree claim.
// Cancellation stops waiting; it does not terminate an AVD or wipe its data.
export async function bootExistingAvd(
  emulator: string,
  adb: string,
  avd: string,
  port: number,
  signal: AbortSignal,
  light = false,
): Promise<DeviceIdentity> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(180000)]);
  const identity = await assertBootTarget(
    avd,
    port,
    await listInstalledAvds(emulator, bounded),
    await inventory(adb, bounded),
    async (candidate) =>
      (await occupied({ host: "127.0.0.1", port: candidate }, bounded)) ||
      (await occupied({ host: "::1", port: candidate }, bounded)),
  );
  bounded.throwIfAborted();
  const child = spawn(emulator, launchFlags(avd, port, light), {
    cwd: dirname(emulator),
    shell: false,
    detached: true,
    windowsHide: false,
    stdio: "ignore",
  });
  let failed = false;
  child.on("error", () => {
    failed = true;
  });
  child.once("exit", (code) => {
    if (code !== 0) failed = true;
  });
  await new Promise<void>((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", () => reject(new Error("emulator-spawn-failed")));
  });
  child.unref();
  await waitForEmulator(
    identity,
    (current) => inventory(adb, current),
    () => failed,
    bounded,
  );
  await waitBoot(adb, identity, 120000, bounded);
  return identity;
}

export interface ManagedEmulator {
  identity: DeviceIdentity;
  process: OwnedProcess;
}

// Startup deadlines must not become lifetime deadlines for a healthy emulator.
export async function awaitManagedBoot(
  owned: OwnedProcess,
  ready: (signal: AbortSignal) => Promise<void>,
  signal: AbortSignal,
  timeoutMs = 180000,
): Promise<void> {
  const controller = new AbortController();
  const bounded = AbortSignal.any([
    controller.signal,
    signal,
    AbortSignal.timeout(timeoutMs),
  ]);
  try {
    await Promise.race([
      ready(bounded),
      owned.exit.then(() => {
        throw new Error("emulator-exited-before-boot");
      }),
    ]);
    bounded.throwIfAborted();
  } catch (error) {
    await owned.stop();
    throw error;
  } finally {
    controller.abort();
  }
}

export async function bootManagedAvd(
  emulator: string,
  adb: string,
  avd: string,
  port: number,
  signal: AbortSignal,
  log: (line: string) => void,
  windowsHelper?: WindowsHelper,
  light = false,
): Promise<ManagedEmulator> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  const identity = await assertBootTarget(
    avd,
    port,
    await listInstalledAvds(emulator, bounded),
    await inventory(adb, bounded),
    async (candidate) =>
      (await occupied({ host: "127.0.0.1", port: candidate }, bounded)) ||
      (await occupied({ host: "::1", port: candidate }, bounded)),
  );
  bounded.throwIfAborted();
  const args = launchFlags(avd, port, light);
  let owned: OwnedProcess;
  if (process.platform === "win32") {
    if (!windowsHelper) throw new Error("windows-job-helper-unavailable");
    const helper = await verifyWindowsHelper(windowsHelper);
    bounded.throwIfAborted();
    owned = await startWindowsJob(
      helper,
      emulator,
      args,
      dirname(emulator),
      signal,
      log,
    );
  } else {
    owned = await startProcess(emulator, args, dirname(emulator), signal, log);
  }
  await awaitManagedBoot(
    owned,
    async (current) => {
      await waitForEmulator(
        identity,
        (querySignal) => inventory(adb, querySignal),
        () => false,
        current,
      );
      await waitBoot(adb, identity, 120000, current);
    },
    signal,
  );
  return { identity, process: owned };
}
