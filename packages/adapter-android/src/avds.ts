import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
export const avdNamePattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

export function parseAvdNames(output: string): string[] {
  return [
    ...new Set(
      output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((name) => avdNamePattern.test(name)),
    ),
  ].sort();
}

export async function listInstalledAvds(
  emulator: string,
  signal: AbortSignal,
): Promise<string[]> {
  signal.throwIfAborted();
  try {
    const { stdout } = await execute(emulator, ["-list-avds"], {
      signal,
      timeout: 10000,
      windowsHide: true,
      maxBuffer: 64 * 1024,
      encoding: "utf8",
      shell: false,
    });
    signal.throwIfAborted();
    return parseAvdNames(stdout);
  } catch {
    signal.throwIfAborted();
    throw new Error("avd-inventory-failed");
  }
}
