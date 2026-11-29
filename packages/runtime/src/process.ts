import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { redact } from "./redact";
export interface OwnedProcess {
  child: ChildProcess;
  exit: Promise<number | null>;
  stop(): Promise<void>;
}
export async function startProcess(
  file: string,
  args: string[],
  cwd: string,
  signal: AbortSignal,
  log: (line: string) => void,
  env?: NodeJS.ProcessEnv,
): Promise<OwnedProcess> {
  signal.throwIfAborted();
  // No implicit shell; Windows batch wrappers are deliberately not executed until quoting is validated.
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(file))
    throw new Error("windows-batch-runner-not-supported");
  if (!file || file.includes("\0") || args.some((a) => a.includes("\0")))
    throw new Error("invalid-command");
  const child = spawn(file, args, {
    cwd,
    env,
    shell: false,
    detached: process.platform !== "win32",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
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
  child.stdout?.on("data", (chunk) => log(redact(String(chunk))));
  child.stderr?.on("data", (chunk) => log(redact(String(chunk))));
  const stop = () =>
    (stopping ??= (async () => {
      const pid = child.pid;
      if (closed || !pid) return;
      if (process.platform === "win32") {
        // Only the live process handle owned by this invocation; no PID reuse recovery or global image-name kill.
        child.kill();
      } else {
        try {
          process.kill(-pid, "SIGTERM");
        } catch {
          /* already gone */
        }
      }
      await Promise.race([exit, delay(1500)]);
      if (!closed) {
        if (process.platform === "win32") child.kill("SIGKILL");
        else
          try {
            process.kill(-pid, "SIGKILL");
          } catch {
            /* already gone */
          }
      }
      await Promise.race([exit, delay(1500)]);
    })());
  const abort = () => {
    void stop();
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
    throw new Error("dependency-missing");
  }
  if (signal.aborted) {
    await stop();
    signal.throwIfAborted();
  }
  return { child, exit, stop };
}
