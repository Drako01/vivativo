import { spawn } from "node:child_process";
import { isAbsolute, extname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { OwnedProcess } from "./process";
import { redact } from "./redact";

export function validateJobArguments(
  helper: string,
  executable: string,
  args: string[],
): void {
  for (const file of [helper, executable])
    if (
      !isAbsolute(file) ||
      extname(file).toLowerCase() !== ".exe" ||
      file.includes("\0")
    )
      throw new Error("windows-job-executable-required");
  if (args.some((arg) => arg.includes("\0")))
    throw new Error("invalid-command");
}

// Helper must come from a trusted extension installation or a test fixture.
// No PATH lookup, workspace binary discovery, PID enumeration or shell.
export async function startWindowsJob(
  helper: string,
  file: string,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  log: (line: string) => void,
  env?: NodeJS.ProcessEnv,
): Promise<OwnedProcess> {
  if (process.platform !== "win32")
    throw new Error("windows-job-host-required");
  signal.throwIfAborted();
  validateJobArguments(helper, file, args);
  const child = spawn(helper, [file, ...args], {
    cwd,
    // The supervisor passes its environment to the process it creates.
    env,
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let closed = false;
  let stopping: Promise<void> | undefined;
  const exit = new Promise<number | null>((resolve) => {
    child.once("close", (code) => {
      closed = true;
      resolve(code);
    });
    child.once("error", () => {
      closed = true;
      resolve(null);
    });
  });
  child.stdin.on("error", () => {});
  child.stdout.on("data", (chunk) => log(redact(String(chunk))));
  child.stderr.on("data", (chunk) => log(redact(String(chunk))));
  const stop = () =>
    (stopping ??= (async () => {
      if (closed) return;
      child.stdin.end();
      await Promise.race([exit, delay(6500)]);
      if (!closed) {
        // Closing the owned supervisor handle closes its non-inherited job.
        child.kill();
        await Promise.race([exit, delay(2000)]);
      }
      if (!closed) throw new Error("windows-job-cleanup-unconfirmed");
    })());
  const abort = () => {
    void stop().catch(() => {});
  };
  signal.addEventListener("abort", abort, { once: true });
  void exit.then(() => signal.removeEventListener("abort", abort));
  try {
    await new Promise<void>((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
  } catch {
    signal.removeEventListener("abort", abort);
    throw new Error("windows-job-helper-unavailable");
  }
  if (signal.aborted) {
    await stop();
    signal.throwIfAborted();
  }
  return { child, exit, stop };
}
