import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  adbCommand,
  verifyDevice,
  type DeviceIdentity,
} from "../../adapter-android/src/adb";
import { startProcess, type OwnedProcess } from "../../runtime/src/process";
import { adbServer, openDeviceSocket } from "./adb-server";
import { sessionPlan, type StreamQuality } from "./session-plan";
import { assertPinnedServer, SCRCPY_PIN } from "./scrcpy-pin";
import { readDeviceVideo, type ControlSender } from "./video-reader";
import type { VideoEvent } from "./video-framing";

export const LIVE_VIEW_DURATIONS = [120, 600, 1800] as const;

export function validateLiveDuration(seconds: number): void {
  if (!LIVE_VIEW_DURATIONS.some((value) => value === seconds))
    throw new Error("scrcpy-duration-not-allowed");
}

export function serverLaunchArgs(
  identity: DeviceIdentity,
  plan: ReturnType<typeof sessionPlan>,
  seconds = 120,
): string[] {
  validateLiveDuration(seconds);
  const canonical = sessionPlan(
    Number.parseInt(plan.id, 16),
    plan.control,
    plan.quality,
  );
  if (
    plan.id !== canonical.id ||
    plan.remoteFile !== canonical.remoteFile ||
    JSON.stringify(plan.serverArgs) !== JSON.stringify(canonical.serverArgs) ||
    !/^emulator-\d{4,5}$/.test(identity.serial)
  )
    throw new Error("scrcpy-server-plan-invalid");
  return [
    "-s",
    identity.serial,
    "shell",
    "timeout",
    String(seconds + 30),
    "env",
    ...canonical.serverArgs,
  ];
}

export function remoteHashMatches(output: string, path: string): boolean {
  const parts = output.trim().split(/\s+/);
  return (
    parts.length === 2 &&
    parts[0] === SCRCPY_PIN.serverSha256 &&
    parts[1] === path
  );
}

/**
 * Waits until no process on the device carries this session's random
 * identifier. It only reads the process list; nothing is signalled.
 */
export async function remoteSessionEnded(
  processes: () => Promise<string>,
  id: string,
  attempts = 20,
  pauseMs = 500,
): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const output = await processes();
      // An unexpected empty listing is not evidence that anything ended.
      if (output.trim() && !output.includes("scid=" + id)) return true;
    } catch {
      return false;
    }
    await delay(pauseMs);
  }
  return false;
}

export async function runScrcpyVideo(
  adb: string,
  identity: DeviceIdentity,
  approvedBytes: Uint8Array,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
  onControl?: (send: ControlSender) => void,
  seconds = 120,
  quality: StreamQuality = "standard",
): Promise<void> {
  validateLiveDuration(seconds);
  signal.throwIfAborted();
  const bytes = Buffer.from(approvedBytes);
  assertPinnedServer(bytes);
  const staging = await mkdtemp(join(tmpdir(), "vivativo-scrcpy-"));
  const controller = new AbortController();
  const bounded = AbortSignal.any([
    signal,
    controller.signal,
    AbortSignal.timeout(seconds * 1000),
  ]);
  const plan = sessionPlan(undefined, !!onControl, quality);
  let owned: OwnedProcess | undefined;
  let pushed = false;
  let exited = false;
  let normalExit = false;
  let launchAttempted = false;
  let cleanupUnconfirmed = false;
  const command = (args: string[], current: AbortSignal, timeout = 10000) =>
    adbCommand(adb, ["-s", identity.serial, ...args], current, timeout);
  try {
    const local = join(staging, "scrcpy-server.jar");
    await writeFile(local, bytes, { mode: 0o600, flag: "wx" });
    // Fails before any effect when a custom ADB server is configured.
    const server = adbServer();
    await verifyDevice(adb, identity, bounded);
    await command(["shell", "test", "!", "-e", plan.remoteFile], bounded);
    // A failed or interrupted push may leave a partial file. Do not remove
    // remote bytes unless their identity can subsequently be verified.
    pushed = true;
    await command(["push", local, plan.remoteFile], bounded, 60000);
    const hash = await command(
      ["shell", "sha256sum", plan.remoteFile],
      bounded,
    );
    if (!remoteHashMatches(hash, plan.remoteFile))
      throw new Error("scrcpy-remote-integrity-mismatch");
    await verifyDevice(adb, identity, bounded);
    bounded.throwIfAborted();
    launchAttempted = true;
    owned = await startProcess(
      adb,
      serverLaunchArgs(identity, plan, seconds),
      staging,
      controller.signal,
      () => {},
    );
    void owned.exit.then((code) => {
      exited = true;
      normalExit = code === 0 && !controller.signal.aborted;
    });
    const startupDeadline = Date.now() + 20000;
    let received = false;
    let handshake = false;
    while (true) {
      bounded.throwIfAborted();
      if (exited) throw new Error("scrcpy-server-exited");
      try {
        await readDeviceVideo(
          (current) =>
            openDeviceSocket(identity.serial, plan.socketName, current, server),
          bounded,
          async (event) => {
            if (!received) {
              await verifyDevice(adb, identity, bounded);
              received = true;
            }
            await sink(event);
          },
          {
            onHandshake: () => {
              handshake = true;
            },
            onControl: onControl
              ? async (send) => {
                  await verifyDevice(adb, identity, bounded);
                  onControl(send);
                }
              : undefined,
          },
        );
        if (!received) throw new Error("scrcpy-video-not-started");
        break;
      } catch (error) {
        bounded.throwIfAborted();
        if (handshake || exited || Date.now() >= startupDeadline) throw error;
        await delay(250, undefined, { signal: bounded });
      }
    }
  } finally {
    // Closing the socket (in readDeviceVideo) allows a normal server exit.
    // Never kill a remote PID or a process by its name.
    if (owned && !exited) await Promise.race([owned.exit, delay(3000)]);
    let remoteStopped = !launchAttempted || normalExit;
    controller.abort();
    if (owned) {
      try {
        await owned.stop();
      } catch {
        cleanupUnconfirmed = true;
      }
    }
    // A server that is slow to leave, or ends with an error, is confirmed gone
    // before its file is touched.
    if (pushed && !remoteStopped)
      remoteStopped = await remoteSessionEnded(
        () =>
          command(
            ["shell", "ps", "-A", "-o", "ARGS"],
            AbortSignal.timeout(5000),
          ),
        plan.id,
      );
    if (pushed && remoteStopped) {
      try {
        const cleanup = AbortSignal.timeout(15000);
        await verifyDevice(adb, identity, cleanup);
        const path = plan.remoteFile;
        const hash = await command(["shell", "sha256sum", path], cleanup);
        if (!remoteHashMatches(hash, path))
          throw new Error("scrcpy-remote-ownership-uncertain");
        await command(["shell", "rm", "--", path], cleanup);
      } catch {
        cleanupUnconfirmed = true;
      }
    } else if (pushed) {
      cleanupUnconfirmed = true;
    }
    await rm(staging, { recursive: true, force: true });
    if (cleanupUnconfirmed)
      throw new Error("scrcpy-session-cleanup-unconfirmed");
  }
}
