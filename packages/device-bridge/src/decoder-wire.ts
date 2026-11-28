import type { VideoEvent } from "./video-framing";

const MAX_CONFIG = 256 * 1024;
const MAX_PTS = BigInt(Number.MAX_SAFE_INTEGER);

export function annexBCodec(bytes: Buffer): string | undefined {
  for (let i = 0; i + 6 < bytes.length; i++) {
    if (bytes[i] || bytes[i + 1] || bytes[i + 2] !== 1) continue;
    const header = i + 3;
    if ((bytes[header]! & 31) === 7)
      return "avc1." + bytes.subarray(header + 1, header + 4).toString("hex");
  }
  return undefined;
}

export type DecoderMessage =
  | {
      kind: "session";
      generation: number;
      width: number;
      height: number;
    }
  | {
      kind: "frame";
      generation: number;
      codec: string;
      timestamp: number;
      keyFrame: boolean;
      reset: boolean;
      data: string;
    };

export class DecoderWire {
  private generation = 0;
  private config = Buffer.alloc(0);
  private codec?: string;
  private origin?: bigint;
  private needsKey = true;

  accept(event: VideoEvent): DecoderMessage | undefined {
    if (event.kind === "session") {
      if (event.generation <= this.generation)
        throw new Error("decoder-generation-invalid");
      this.generation = event.generation;
      this.config = Buffer.alloc(0);
      this.codec = undefined;
      this.origin = undefined;
      this.needsKey = true;
      return {
        kind: "session",
        generation: event.generation,
        width: event.width,
        height: event.height,
      };
    }
    if (!this.generation || event.generation !== this.generation)
      throw new Error("decoder-generation-invalid");
    if (event.config) {
      if (!this.needsKey) this.config = Buffer.alloc(0);
      if (this.config.length + event.bytes.length > MAX_CONFIG)
        throw new Error("decoder-config-budget-exceeded");
      this.config = Buffer.concat([this.config, event.bytes]);
      this.needsKey = true;
      return;
    }
    if (this.needsKey && !event.keyFrame) return;
    if (event.ptsUs === null) throw new Error("decoder-timestamp-missing");
    const reset = this.needsKey;
    let bytes = event.bytes;
    if (event.keyFrame) {
      if (this.config.length)
        bytes = Buffer.concat([this.config, event.bytes]);
      const codec = annexBCodec(bytes) ?? this.codec;
      if (!codec) throw new Error("decoder-h264-sps-missing");
      if (this.codec && codec !== this.codec && !reset)
        throw new Error("decoder-codec-changed");
      this.codec = codec;
      this.needsKey = false;
    }
    if (!this.codec) throw new Error("decoder-h264-sps-missing");
    this.origin ??= event.ptsUs;
    const timestamp = event.ptsUs - this.origin;
    if (timestamp > MAX_PTS || timestamp < -MAX_PTS)
      throw new Error("decoder-timestamp-out-of-range");
    return {
      kind: "frame",
      generation: event.generation,
      codec: this.codec,
      timestamp: Number(timestamp),
      keyFrame: event.keyFrame,
      reset,
      data: bytes.toString("base64"),
    };
  }
}

export function parsePreviewReply(
  value: unknown,
): { kind: "ready" | "error" } | { kind: "ack"; seq: number } | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const message = value as Record<string, unknown>;
  if (
    (message.kind === "ready" || message.kind === "error") &&
    Object.keys(message).length === 1
  )
    return { kind: message.kind };
  if (
    message.kind === "ack" &&
    Object.keys(message).length === 2 &&
    typeof message.seq === "number" &&
    Number.isSafeInteger(message.seq) &&
    message.seq > 0
  )
    return { kind: "ack", seq: message.seq };
}
