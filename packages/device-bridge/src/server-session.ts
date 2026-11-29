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
import { openVideoTunnel, sessionPlan } from "./adb-tunnel";
import { assertPinnedServer, SCRCPY_PIN } from "./scrcpy-pin";
import { readLoopbackVideo, type ControlSender } from "./video-reader";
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
  const canonical = sessionPlan(Number.parseInt(plan.id, 16), plan.control);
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

export async function runScrcpyVideo(
  adb: string,
  identity: DeviceIdentity,
  approvedBytes: Uint8Array,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
  onControl?: (send: ControlSender) => void,
  seconds = 120,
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
  let tunnel: Awaited<ReturnType<typeof openVideoTunnel>> | undefined;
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
    tunnel = await openVideoTunnel(
      adb,
      identity,
      bounded,
      undefined,
      !!onControl,
    );
    const { plan, port } = tunnel;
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
        await readLoopbackVideo(
          port,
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
    // Closing the socket (in readLoopbackVideo) allows a normal server exit.
    // Never kill a remote PID or a process by its name.
    if (owned && !exited) await Promise.race([owned.exit, delay(3000)]);
    const remoteStopped = !launchAttempted || normalExit;
    controller.abort();
    if (owned) {
      try {
        await owned.stop();
      } catch {
        cleanupUnconfirmed = true;
      }
    }
    if (tunnel) {
      try {
        await tunnel.close();
      } catch {
        cleanupUnconfirmed = true;
      }
      if (pushed && remoteStopped) {
        try {
          const cleanup = AbortSignal.timeout(15000);
          await verifyDevice(adb, identity, cleanup);
          const path = tunnel.plan.remoteFile;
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
    }
    await rm(staging, { recursive: true, force: true });
    if (cleanupUnconfirmed)
      throw new Error("scrcpy-session-cleanup-unconfirmed");
  }
}
