// Interactive fallback: a scrcpy desktop client that the developer installed
// and chose. Vivativo never downloads it and stops only the process it starts.
import { stat, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute } from "node:path";
import {
  verifyDevice,
  type DeviceIdentity,
} from "../../adapter-android/src/adb";
import { startProcess, type OwnedProcess } from "../../runtime/src/process";
import { startWindowsJob } from "../../runtime/src/windows-job";
import {
  verifyWindowsHelper,
  type WindowsHelper,
} from "../../runtime/src/windows-helper";

export async function resolveViewer(
  path: string,
  platform: NodeJS.Platform = process.platform,
): Promise<string> {
  const expected = platform === "win32" ? "scrcpy.exe" : "scrcpy";
  if (!isAbsolute(path)) throw new Error("external-viewer-invalid");
  const real = await realpath(path);
  if (basename(real).toLowerCase() !== expected || !(await stat(real)).isFile())
    throw new Error("external-viewer-invalid");
  return real;
}

export function viewerArguments(identity: DeviceIdentity): string[] {
  if (!/^emulator-\d{4,5}$/.test(identity.serial))
    throw new Error("scrcpy-emulator-required");
  return [
    "--serial",
    identity.serial,
    // The embedded view never shares the clipboard; neither does this one.
    "--no-clipboard-autosync",
    "--window-title",
    "Vivativo " + identity.serial,
  ];
}

export async function startExternalViewer(
  viewer: string,
  adb: string,
  identity: DeviceIdentity,
  signal: AbortSignal,
  log: (line: string) => void,
  windowsHelper?: WindowsHelper,
): Promise<OwnedProcess> {
  const file = await resolveViewer(viewer);
  const args = viewerArguments(identity);
  await verifyDevice(adb, identity, signal);
  // scrcpy uses the same adb that identified the emulator.
  const env = { ...process.env, ADB: adb };
  if (process.platform !== "win32")
    return startProcess(file, args, dirname(file), signal, log, env);
  if (!windowsHelper) throw new Error("windows-job-helper-unavailable");
  return startWindowsJob(
    await verifyWindowsHelper(windowsHelper),
    file,
    args,
    dirname(file),
    signal,
    log,
    env,
  );
}
