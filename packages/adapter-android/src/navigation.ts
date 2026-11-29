import { adbCommand, verifyDevice, type DeviceIdentity } from "./adb";

export type Navigation = "back" | "home" | "overview";

export function navigationArgs(
  identity: DeviceIdentity,
  action: Navigation,
): string[] {
  if (!/^emulator-\d{4,5}$/.test(identity.serial))
    throw new Error("navigation-emulator-required");
  const key =
    action === "back"
      ? "KEYCODE_BACK"
      : action === "home"
        ? "KEYCODE_HOME"
        : action === "overview"
          ? "KEYCODE_APP_SWITCH"
          : undefined;
  if (!key) throw new Error("navigation-action-invalid");
  return ["-s", identity.serial, "shell", "input", "keyevent", key];
}

interface NavigationOps {
  verify: typeof verifyDevice;
  command: typeof adbCommand;
}

export async function navigateAndroid(
  adb: string,
  identity: DeviceIdentity,
  action: Navigation,
  signal: AbortSignal,
  assertApproved: () => Promise<void>,
  ops: NavigationOps = { verify: verifyDevice, command: adbCommand },
): Promise<void> {
  const args = navigationArgs(identity, action);
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(15000)]);
  bounded.throwIfAborted();
  await ops.verify(adb, identity, bounded);
  await assertApproved();
  bounded.throwIfAborted();
  await ops.command(adb, args, bounded);
  await ops.verify(adb, identity, bounded);
}
