import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { adbCommand, verifyDevice, type DeviceIdentity } from "./adb";

const execute = promisify(execFile);
const limit = 12 * 1024 * 1024;

export function validateScreenshot(bytes: Buffer): void {
  if (
    bytes.length < 45 ||
    bytes.length > limit ||
    !bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString("ascii", 12, 16) !== "IHDR" ||
    bytes.toString("ascii", bytes.length - 8, bytes.length - 4) !== "IEND" ||
    bytes.readUInt32BE(bytes.length - 12) !== 0
  )
    throw new Error("android-screenshot-invalid");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (
    !width ||
    !height ||
    width > 8192 ||
    height > 8192 ||
    width * height > 16777216
  )
    throw new Error("android-screenshot-dimensions");
}

/** Binary output of a command run on the device. */
async function readDevice(
  adb: string,
  identity: DeviceIdentity,
  args: string[],
  signal: AbortSignal,
): Promise<Buffer> {
  try {
    const result = await execute(
      adb,
      ["-s", identity.serial, "exec-out", ...args],
      {
        signal,
        timeout: 10000,
        maxBuffer: limit,
        encoding: "buffer",
        windowsHide: true,
        shell: false,
      },
    );
    return result.stdout;
  } catch {
    signal.throwIfAborted();
    throw new Error("android-screenshot-failed");
  }
}

export async function captureScreenshot(
  adb: string,
  identity: DeviceIdentity,
  signal: AbortSignal,
): Promise<Buffer> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  await verifyDevice(adb, identity, bounded);
  const bytes = await readDevice(adb, identity, ["screencap", "-p"], bounded);
  validateScreenshot(bytes);
  await verifyDevice(adb, identity, bounded);
  bounded.throwIfAborted();
  return bytes;
}

export const SCREENSHOT_FOLDER = "/sdcard/Pictures/Vivativo";

/** Local time, so the name matches what the developer saw on the clock. */
export function screenshotName(now: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return (
    "Vivativo_" +
    now.getFullYear() +
    two(now.getMonth() + 1) +
    two(now.getDate()) +
    "-" +
    two(now.getHours()) +
    two(now.getMinutes()) +
    two(now.getSeconds()) +
    "-" +
    String(now.getMilliseconds()).padStart(3, "0") +
    ".png"
  );
}

export interface ScreenshotDevice {
  verify(signal: AbortSignal): Promise<void>;
  /** Rejects when the device command exits with a failure. */
  shell(args: string[], signal: AbortSignal): Promise<string>;
  read(path: string, signal: AbortSignal): Promise<Buffer>;
}

export function adbScreenshotDevice(
  adb: string,
  identity: DeviceIdentity,
): ScreenshotDevice {
  return {
    verify: (signal) => verifyDevice(adb, identity, signal),
    shell: (args, signal) =>
      adbCommand(adb, ["-s", identity.serial, "shell", ...args], signal),
    read: (path, signal) => readDevice(adb, identity, ["cat", path], signal),
  };
}

/**
 * Saves a screenshot in the emulator's own pictures folder. Arguments reach the
 * device shell, so the path is generated here and never contains user input.
 * An existing file is never replaced.
 */
export async function saveScreenshotOnDevice(
  device: ScreenshotDevice,
  now: Date,
  signal: AbortSignal,
): Promise<{ path: string; indexed: boolean }> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  const path = SCREENSHOT_FOLDER + "/" + screenshotName(now);
  await device.verify(bounded);
  await device.shell(["mkdir", "-p", SCREENSHOT_FOLDER], bounded);
  try {
    await device.shell(["test", "!", "-e", path], bounded);
  } catch {
    bounded.throwIfAborted();
    throw new Error("android-screenshot-exists");
  }
  await device.shell(["screencap", "-p", path], bounded);
  validateScreenshot(await device.read(path, bounded));
  let indexed = true;
  try {
    // Asks the media library to list the file so gallery apps show it.
    await device.shell(
      [
        "am",
        "broadcast",
        "-a",
        "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
        "-d",
        "file://" + path,
      ],
      bounded,
    );
  } catch {
    bounded.throwIfAborted();
    indexed = false;
  }
  await device.verify(bounded);
  bounded.throwIfAborted();
  return { path, indexed };
}
