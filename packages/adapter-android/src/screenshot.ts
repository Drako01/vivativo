import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { verifyDevice, type DeviceIdentity } from "./adb";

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

export async function captureScreenshot(
  adb: string,
  identity: DeviceIdentity,
  signal: AbortSignal,
): Promise<Buffer> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  await verifyDevice(adb, identity, bounded);
  let bytes: Buffer;
  try {
    const result = await execute(
      adb,
      ["-s", identity.serial, "exec-out", "screencap", "-p"],
      {
        signal: bounded,
        timeout: 10000,
        maxBuffer: limit,
        encoding: "buffer",
        windowsHide: true,
        shell: false,
      },
    );
    bytes = result.stdout;
  } catch {
    bounded.throwIfAborted();
    throw new Error("android-screenshot-failed");
  }
  validateScreenshot(bytes);
  await verifyDevice(adb, identity, bounded);
  bounded.throwIfAborted();
  return bytes;
}
