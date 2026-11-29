import { setTimeout as delay } from "node:timers/promises";
import { adbCommand, verifyDevice, waitBoot, type DeviceIdentity } from "./adb";
import { resolveApk } from "./metadata";
import { waitForeground } from "./foreground";
import { installApk } from "./install";
import { findCrash } from "./crash";

async function readCrash(
  adb: string,
  identity: DeviceIdentity,
  applicationId: string,
  options: { since: number; signal: AbortSignal },
) {
  try {
    return findCrash(
      await adbCommand(
        adb,
        [
          "-s",
          identity.serial,
          "logcat",
          "-d",
          "-b",
          "crash",
          "-v",
          "epoch",
          "-t",
          "200",
        ],
        options.signal,
      ),
      applicationId,
      options.since,
    );
  } catch {
    options.signal.throwIfAborted();
    // Without the log the original launch result stands.
    return undefined;
  }
}

export interface DeploymentResult {
  deviceReady: boolean;
  appInstalled: boolean;
  activityLaunched: boolean;
  foregroundVerified: boolean;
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
  assertApproved?: () => Promise<void>,
  log: (line: string) => void = () => {},
): Promise<DeploymentResult> {
  await waitBoot(adb, identity, 120000, signal);
  const artifact = await resolveApk(root, metadataPath);
  await verifyDevice(adb, identity, signal);
  await assertApproved?.();
  signal.throwIfAborted();
  await installApk(adb, identity, artifact.apk, signal);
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
  await verifyDevice(adb, identity, signal);
  await assertApproved?.();
  signal.throwIfAborted();
  const shell = (args: string[], current: AbortSignal, timeout?: number) =>
    adbCommand(
      adb,
      ["-s", identity.serial, "shell", ...args],
      current,
      timeout,
    );
  // The device clock bounds the crash search to this launch.
  const started = Number(await shell(["date", "+%s"], signal));
  try {
    const launch = await shell(
      ["am", "start", "-W", "-n", component],
      signal,
      30000,
    );
    if (!/^Status: ok\s*$/m.test(launch))
      throw new Error("activity-launch-failed");
    await waitForeground(
      artifact.applicationId,
      async (bounded) => {
        await verifyDevice(adb, identity, bounded);
        return shell(["dumpsys", "activity", "activities"], bounded);
      },
      15000,
      signal,
    );
    // An application can reach the foreground and fail right afterwards.
    await delay(1500, undefined, { signal });
    const crash = await readCrash(adb, identity, artifact.applicationId, {
      since: started,
      signal,
    });
    if (crash) throw new Error("android-app-crashed");
  } catch (error) {
    signal.throwIfAborted();
    const crash = await readCrash(adb, identity, artifact.applicationId, {
      since: started,
      signal,
    });
    if (!crash) throw error;
    for (const line of crash) log(line);
    throw new Error("android-app-crashed");
  }
  return {
    deviceReady: true,
    appInstalled: true,
    activityLaunched: true,
    foregroundVerified: true,
    streamConnected: false,
  };
}
