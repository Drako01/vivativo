import { randomInt } from "node:crypto";
import {
  adbCommand,
  verifyDevice,
  type DeviceIdentity,
} from "../../adapter-android/src/adb";
import { SCRCPY_PIN } from "./scrcpy-pin";

export interface Forward {
  serial: string;
  port: number;
  remote: string;
}

export function parseForwards(text: string): Forward[] {
  const entries: Forward[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^(\S+)\s+tcp:(\d{1,5})\s+(\S+)$/.exec(line.trim());
    if (!match) continue;
    const port = Number(match[2]);
    if (port > 0 && port <= 65535)
      entries.push({ serial: match[1]!, port, remote: match[3]! });
  }
  return entries;
}

export function sessionPlan(scid = randomInt(1, 0x80000000), control = false) {
  if (!Number.isInteger(scid) || scid < 1 || scid > 0x7fffffff)
    throw new Error("scrcpy-invalid-session");
  const id = scid.toString(16).padStart(8, "0");
  const remoteFile = "/data/local/tmp/vivativo-" + id + ".jar";
  return {
    id,
    control,
    remoteFile,
    remote: "localabstract:scrcpy_" + id,
    serverArgs: [
      "CLASSPATH=" + remoteFile,
      "app_process",
      "/",
      "com.genymobile.scrcpy.Server",
      SCRCPY_PIN.version,
      "scid=" + id,
      "tunnel_forward=true",
      "video=true",
      "video_codec=h264",
      "audio=false",
      "control=" + String(control),
      "clipboard_autosync=false",
      "power_on=false",
      "stay_awake=false",
      "show_touches=false",
      "cleanup=false",
      "send_dummy_byte=true",
      "send_device_meta=false",
      "send_stream_meta=true",
      "send_frame_meta=true",
      "max_size=1280",
      "max_fps=30",
      "video_bit_rate=4000000",
    ],
  };
}

interface TunnelOps {
  command: typeof adbCommand;
  verify: typeof verifyDevice;
}

export async function openVideoTunnel(
  adb: string,
  identity: DeviceIdentity,
  signal: AbortSignal,
  ops: TunnelOps = { command: adbCommand, verify: verifyDevice },
  control = false,
) {
  if (!/^emulator-\d{4,5}$/.test(identity.serial))
    throw new Error("scrcpy-emulator-required");
  if (process.env.ADB_SERVER_SOCKET || process.env.ANDROID_ADB_SERVER_ADDRESS)
    throw new Error("scrcpy-custom-adb-server-not-supported");
  const plan = sessionPlan(undefined, control);
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  const command = (args: string[], current: AbortSignal) =>
    ops.command(adb, ["-s", identity.serial, ...args], current);
  const list = async (current: AbortSignal) =>
    parseForwards(await command(["forward", "--list"], current));
  const matching = (items: Forward[]) =>
    items.filter(
      (item) => item.serial === identity.serial && item.remote === plan.remote,
    );
  let attempted = false;
  let port: number | undefined;
  let closing: Promise<void> | undefined;
  const close = () =>
    (closing ??= (async () => {
      if (!attempted) return;
      const cleanup = AbortSignal.timeout(15000);
      await ops.verify(adb, identity, cleanup);
      const entries = matching(await list(cleanup));
      if (entries.length === 0) return;
      if (entries.length !== 1 || (port && entries[0]?.port !== port))
        throw new Error("scrcpy-tunnel-ownership-uncertain");
      const entry = entries[0]!;
      await command(["forward", "--remove", "tcp:" + entry.port], cleanup);
      if (matching(await list(cleanup)).length)
        throw new Error("scrcpy-tunnel-cleanup-failed");
    })());
  try {
    await ops.verify(adb, identity, bounded);
    if ((await list(bounded)).some((item) => item.remote === plan.remote))
      throw new Error("scrcpy-tunnel-collision");
    bounded.throwIfAborted();
    attempted = true;
    const response = await command(
      ["forward", "--no-rebind", "tcp:0", plan.remote],
      bounded,
    );
    if (!/^[1-9]\d{0,4}$/.test(response) || Number(response) > 65535)
      throw new Error("scrcpy-invalid-forward-port");
    port = Number(response);
    await ops.verify(adb, identity, bounded);
    const entries = matching(await list(bounded));
    if (entries.length !== 1 || entries[0]?.port !== port)
      throw new Error("scrcpy-tunnel-not-confirmed");
    bounded.throwIfAborted();
    return { plan, port, host: "127.0.0.1" as const, close };
  } catch (error) {
    try {
      await close();
    } catch {
      throw new Error("scrcpy-tunnel-cleanup-unconfirmed");
    }
    throw error;
  }
}
