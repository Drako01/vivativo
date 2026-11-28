import { adbCommand, verifyDevice, waitBoot, type DeviceIdentity } from "./adb";
import { resolveApk } from "./metadata";

export interface DeploymentResult {
  deviceReady: boolean;
  appInstalled: boolean;
  activityLaunched: boolean;
  streamConnected: false;
}
// This function does not choose a device, build scripts, wipe data, or open a stream.
// Call only from an explicitly approved, trusted plan with an identified emulator.
export async function deployApk(
  root: string,
  adb: string,
  identity: DeviceIdentity,
  metadataPath: string,
  signal: AbortSignal,
): Promise<DeploymentResult> {
  await waitBoot(adb, identity, 120000, signal);
  const artifact = await resolveApk(root, metadataPath);
  await verifyDevice(adb, identity, signal);
  const result = await adbCommand(
    adb,
    ["-s", identity.serial, "install", "-r", artifact.apk],
    signal,
    120000,
  );
  if (!/^Success$/m.test(result)) throw new Error("apk-install-failed");
  await verifyDevice(adb, identity, signal);
  const activity = await adbCommand(
    adb,
    [
      "-s",
      identity.serial,
      "shell",
      "cmd",
      "package",
      "resolve-activity",
      "--brief",
      artifact.applicationId,
    ],
    signal,
  );
  const component = activity.split(/\r?\n/).at(-1) ?? "";
  if (
    !component.startsWith(artifact.applicationId + "/") ||
    !/^[A-Za-z0-9_.$]+\/[A-Za-z0-9_.$]+$/.test(component)
  )
    throw new Error("activity-not-resolved");
  const launch = await adbCommand(
    adb,
    ["-s", identity.serial, "shell", "am", "start", "-W", "-n", component],
    signal,
    30000,
  );
  if (!/^Status: ok$/m.test(launch)) throw new Error("activity-launch-failed");
  return {
    deviceReady: true,
    appInstalled: true,
    activityLaunched: true,
    streamConnected: false,
  };
}
