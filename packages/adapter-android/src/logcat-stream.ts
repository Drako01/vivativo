import { spawn } from "node:child_process";
import type { DeviceIdentity } from "./adb";
import { adbCommand, verifyDevice } from "./adb";
import { parseSinglePid, validApplicationId } from "./logcat";
import { redact } from "../../runtime/src/redact";

const maxLineLength = 4096;

export interface LineLimit {
  /** Lines forwarded per second before the rest of that second is dropped. */
  perSecond: number;
  now?: () => number;
}

/**
 * Splits process output into redacted lines, bounded in length and rate. The
 * number of lines dropped is reported when the next second starts.
 */
export function lineSink(
  emit: (line: string) => void,
  { perSecond, now = Date.now }: LineLimit,
) {
  let pending = "";
  let second = 0;
  let sent = 0;
  let dropped = 0;
  const flush = (line: string) => {
    const current = Math.floor(now() / 1000);
    if (current !== second) {
      if (dropped) emit(`… ${dropped} lines omitted`);
      second = current;
      sent = 0;
      dropped = 0;
    }
    if (sent >= perSecond) {
      dropped++;
      return;
    }
    sent++;
    emit(redact(line.slice(0, maxLineLength)));
  };
  return (chunk: string) => {
    pending += chunk;
    const lines = pending.split("\n");
    // A runaway line without a break is cut rather than accumulated.
    pending = lines.pop()!.slice(-maxLineLength);
    for (const line of lines) if (line.trim()) flush(line.replace(/\r$/, ""));
  };
}

export type LogcatEnd = "stopped" | "app-exited" | "disconnected";

/**
 * Streams the log of the running application process until it exits, the
 * signal aborts or the time limit passes. Only the adb client started here is
 * stopped; device buffers are never cleared.
 */
export async function followAppLogcat(
  adb: string,
  identity: DeviceIdentity,
  applicationId: string,
  signal: AbortSignal,
  log: (line: string) => void,
  limitMs = 30 * 60 * 1000,
  pollMs = 2000,
): Promise<LogcatEnd> {
  if (!validApplicationId(applicationId))
    throw new Error("android-invalid-application-id");
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(limitMs)]);
  const readPid = async () =>
    parseSinglePid(
      await adbCommand(
        adb,
        ["-s", identity.serial, "shell", "pidof", applicationId],
        bounded,
      ),
    );
  await verifyDevice(adb, identity, bounded);
  const pid = await readPid();
  const child = spawn(
    adb,
    [
      "-s",
      identity.serial,
      "logcat",
      "-b",
      "main",
      "-b",
      "crash",
      "--pid=" + pid,
      "-v",
      "threadtime",
      "-T",
      "50",
    ],
    { shell: false, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  const sink = lineSink(log, { perSecond: 200 });
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", sink);
  const closed = new Promise<LogcatEnd>((resolve) => {
    child.once("error", () => resolve("disconnected"));
    child.once("close", () => resolve("disconnected"));
  });
  let timer: NodeJS.Timeout | undefined;
  // logcat keeps running after the process dies, so the PID is watched.
  const watched = new Promise<LogcatEnd>((resolve) => {
    const check = async () => {
      try {
        if ((await readPid()) !== pid) return resolve("app-exited");
      } catch {
        if (bounded.aborted) return resolve("stopped");
        return resolve("app-exited");
      }
      timer = setTimeout(check, pollMs);
    };
    timer = setTimeout(check, pollMs);
  });
  const aborted = new Promise<LogcatEnd>((resolve) => {
    if (bounded.aborted) resolve("stopped");
    bounded.addEventListener("abort", () => resolve("stopped"), {
      once: true,
    });
  });
  try {
    const reason = await Promise.race([closed, watched, aborted]);
    return signal.aborted || bounded.aborted ? "stopped" : reason;
  } finally {
    clearTimeout(timer);
    child.kill();
    await closed;
  }
}
