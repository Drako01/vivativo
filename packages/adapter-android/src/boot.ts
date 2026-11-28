import { spawn } from "node:child_process";
import { dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { occupied } from "../../runtime/src/ports";
import { inventory, waitBoot, type DeviceIdentity } from "./adb";
import { listInstalledAvds } from "./avds";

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
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(avd))
    throw new Error("invalid-avd-name");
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
  const child = spawn(emulator, ["-avd", avd, "-port", String(port)], {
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
