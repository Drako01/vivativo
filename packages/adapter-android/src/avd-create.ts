import { execFile } from "node:child_process";
import { lstat, readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { avdNamePattern, listInstalledAvds } from "./avds";
import type { InstalledImage } from "./installed-images";

const mainClass = "com.android.sdklib.tool.AvdManagerCli";
const devicePattern = /^[A-Za-z0-9][A-Za-z0-9_.() -]{0,63}$/;

export interface AvdManager {
  toolsDir: string;
  classpath: string;
}

/** Newest command-line tools inside the SDK, preferring `latest`. */
export async function discoverAvdManager(
  sdk: string,
): Promise<AvdManager | undefined> {
  const root = join(sdk, "cmdline-tools");
  let versions: string[];
  try {
    versions = await readdir(root);
  } catch {
    return undefined;
  }
  const ordered = versions
    .filter((name) => name === "latest" || /^\d+(?:\.\d+)*$/.test(name))
    .sort(
      (a, b) =>
        Number(b === "latest") - Number(a === "latest") ||
        b.localeCompare(a, "en", { numeric: true }),
    );
  for (const version of ordered) {
    const toolsDir = join(root, version);
    const classpath = join(toolsDir, "lib", "avdmanager-classpath.jar");
    try {
      if ((await stat(classpath)).isFile())
        return {
          toolsDir: await realpath(toolsDir),
          classpath: await realpath(classpath),
        };
    } catch {
      continue;
    }
  }
  return undefined;
}

export function avdHome(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.ANDROID_AVD_HOME ??
    join(env.ANDROID_USER_HOME ?? join(homedir(), ".android"), "avd")
  );
}

export type RunAvdManager = (
  args: string[],
  signal: AbortSignal,
) => Promise<string>;

/**
 * Runs the AVD manager main class with the JDK directly. The shipped launcher
 * is a batch or shell script, which would require a shell.
 */
export function avdManagerRunner(
  java: string,
  manager: AvdManager,
  env: NodeJS.ProcessEnv = process.env,
): RunAvdManager {
  return (args, signal) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        java,
        [
          "-Dcom.android.sdkmanager.toolsdir=" + manager.toolsDir,
          "-classpath",
          manager.classpath,
          mainClass,
          ...args,
        ],
        {
          env,
          signal,
          timeout: 60000,
          windowsHide: true,
          maxBuffer: 256 * 1024,
          encoding: "utf8",
          shell: false,
        },
        (error, stdout) => {
          if (!error) return resolve(stdout);
          reject(
            new Error(signal.aborted ? "avd-cancelled" : "avdmanager-failed"),
          );
        },
      );
      // Decline the custom hardware profile prompt; nothing else is answered.
      child.stdin?.on("error", () => {});
      child.stdin?.end("no\n");
    });
}

export function parseDeviceProfiles(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => devicePattern.test(line));
}

export async function listDeviceProfiles(
  run: RunAvdManager,
  signal: AbortSignal,
): Promise<string[]> {
  return parseDeviceProfiles(await run(["list", "device", "-c"], signal));
}

async function present(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Fails when the name is invalid or any trace of an AVD already uses it. */
export async function assertAvdNameFree(
  name: string,
  existing: string[],
  home: string,
): Promise<void> {
  if (!avdNamePattern.test(name)) throw new Error("invalid-avd-name");
  // Windows and macOS treat names differing only in case as the same files.
  if (existing.some((other) => other.toLowerCase() === name.toLowerCase()))
    throw new Error("avd-already-exists");
  for (const suffix of [".ini", ".avd"])
    if (await present(join(home, name + suffix)))
      throw new Error("avd-already-exists");
}

export interface CreateAvdOptions {
  name: string;
  device: string;
  image: Pick<InstalledImage, "packageId">;
  run: RunAvdManager;
  installed: (signal: AbortSignal) => Promise<string[]>;
  home?: string;
}

export function installedAvds(emulator: string) {
  return (signal: AbortSignal) => listInstalledAvds(emulator, signal);
}

/**
 * Creates an AVD from an already installed image. `--force` is never passed, so
 * nothing is overwritten or wiped, and nothing is downloaded.
 */
export async function createAvd(
  options: CreateAvdOptions,
  signal: AbortSignal,
): Promise<void> {
  const { name, device, image, run, installed } = options;
  if (!devicePattern.test(device)) throw new Error("invalid-device-profile");
  await assertAvdNameFree(
    name,
    await installed(signal),
    options.home ?? avdHome(),
  );
  signal.throwIfAborted();
  await run(
    ["create", "avd", "-n", name, "-k", image.packageId, "-d", device],
    signal,
  );
  if (!(await installed(signal)).includes(name))
    throw new Error("avd-creation-unverified");
}
