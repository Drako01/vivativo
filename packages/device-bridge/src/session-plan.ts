import { randomInt } from "node:crypto";
import { SCRCPY_PIN } from "./scrcpy-pin";

export const STREAM_QUALITY = {
  standard: { maxSize: 1280, maxFps: 30, bitRate: 4000000 },
  light: { maxSize: 800, maxFps: 20, bitRate: 2000000 },
} as const;

export type StreamQuality = keyof typeof STREAM_QUALITY;

/** The scoped names and fixed server arguments of one streaming session. */
export function sessionPlan(
  scid = randomInt(1, 0x80000000),
  control = false,
  quality: StreamQuality = "standard",
) {
  if (!Number.isInteger(scid) || scid < 1 || scid > 0x7fffffff)
    throw new Error("scrcpy-invalid-session");
  const id = scid.toString(16).padStart(8, "0");
  const remoteFile = "/data/local/tmp/vivativo-" + id + ".jar";
  const limits = STREAM_QUALITY[quality];
  if (!limits) throw new Error("scrcpy-server-plan-invalid");
  return {
    id,
    control,
    quality,
    remoteFile,
    socketName: "scrcpy_" + id,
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
      "max_size=" + limits.maxSize,
      "max_fps=" + limits.maxFps,
      "video_bit_rate=" + limits.bitRate,
    ],
  };
}
