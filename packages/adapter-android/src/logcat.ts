import { adbCommand, verifyDevice, type DeviceIdentity } from "./adb";
import { LogBuffer } from "../../runtime/src/redact";

export function validApplicationId(value: string): boolean {
  return (
    value.length <= 255 &&
    /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(value)
  );
}

export function parseSinglePid(value: string): string {
  const pid = value.trim();
  if (!/^[1-9]\d{0,9}$/.test(pid) || Number(pid) > 2147483647)
    throw new Error("android-app-pid-unavailable");
  return pid;
}

interface LogcatOps {
  command: typeof adbCommand;
  verify: typeof verifyDevice;
}

export async function readAppLogcat(
  adb: string,
  identity: DeviceIdentity,
  applicationId: string,
  signal: AbortSignal,
  ops: LogcatOps = { command: adbCommand, verify: verifyDevice },
): Promise<string[]> {
  if (!validApplicationId(applicationId))
    throw new Error("android-invalid-application-id");
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  bounded.throwIfAborted();
  const readPid = async () =>
    parseSinglePid(
      await ops.command(
        adb,
        ["-s", identity.serial, "shell", "pidof", applicationId],
        bounded,
      ),
    );
  await ops.verify(adb, identity, bounded);
  const pid = await readPid();
  const raw = await ops.command(
    adb,
    [
      "-s",
      identity.serial,
      "logcat",
      "-d",
      "-b",
      "main",
      "-b",
      "crash",
      "--pid=" + pid,
      "-t",
      "200",
      "-v",
      "threadtime",
    ],
    bounded,
  );
  await ops.verify(adb, identity, bounded);
  if ((await readPid()) !== pid) throw new Error("android-app-pid-changed");
  bounded.throwIfAborted();
  const buffer = new LogBuffer();
  for (const line of raw.split(/\r?\n/).slice(-200)) {
    if (line) buffer.append(line);
  }
  return buffer.snapshot();
}
