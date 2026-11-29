import { execFile } from "node:child_process";
import { connect } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import type { CommandSpec, HealthSpec } from "../../contracts/src/manifest";
import { resolveWindowsExecutable } from "./windows-command";

const commandAttemptMs = 5000;

/** Exit status is the only signal; output is discarded as it may hold secrets. */
async function commandSucceeds(
  command: CommandSpec,
  cwd: string,
  signal: AbortSignal,
): Promise<boolean> {
  const file =
    process.platform === "win32"
      ? (await resolveWindowsExecutable(command.file)).path
      : command.file;
  return new Promise((resolve) => {
    execFile(
      file,
      command.args,
      {
        cwd,
        signal,
        timeout: commandAttemptMs,
        killSignal: "SIGKILL",
        maxBuffer: 64 * 1024,
        windowsHide: true,
      },
      (error) => resolve(!error),
    );
  });
}
export async function probe(
  spec: HealthSpec,
  signal: AbortSignal,
  cwd?: string,
): Promise<boolean> {
  signal.throwIfAborted();
  if ("all" in spec) {
    const results = await Promise.all(
      spec.all.map((p) => probe(p, signal, cwd)),
    );
    return results.every(Boolean);
  }
  if (spec.type === "command") {
    if (!cwd) throw new Error("command-probe-requires-cwd");
    const succeeded = await commandSucceeds(spec.exec, cwd, signal);
    signal.throwIfAborted();
    return succeeded;
  }
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(1500)]);
  if (spec.type === "http") {
    try {
      const response = await fetch(spec.url, {
        signal: bounded,
        redirect: "error",
      });
      await response.body?.cancel();
      bounded.throwIfAborted();
      return response.status === spec.status;
    } catch {
      return false;
    }
  }
  return new Promise((resolve) => {
    const socket = connect({ host: spec.host, port: spec.port });
    const finish = (result: boolean) => {
      bounded.removeEventListener("abort", abort);
      socket.destroy();
      resolve(result);
    };
    const abort = () => finish(false);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    bounded.addEventListener("abort", abort, { once: true });
    if (bounded.aborted) abort();
  });
}
export async function waitHealthy(
  spec: HealthSpec,
  timeout: number,
  signal: AbortSignal,
  cwd?: string,
) {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  let interval = 100;
  while (!bounded.aborted) {
    // A cancelled attempt falls through to the timeout or abort below.
    if (
      await probe(spec, bounded, cwd).catch((error) => {
        if (bounded.aborted) return false;
        throw error;
      })
    ) {
      bounded.throwIfAborted();
      return;
    }
    await delay(interval, undefined, { signal: bounded }).catch(
      () => undefined,
    );
    interval = Math.min(interval * 2, 1500);
  }
  signal.throwIfAborted();
  throw new Error("readiness-timeout");
}
