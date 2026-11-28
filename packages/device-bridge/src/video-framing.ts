// scrcpy 5.0.1 H.264 socket after transport dummy byte and device metadata.
// See docs/architecture/ADR-005.md for the pinned upstream protocol.
const CONFIG = 1n << 62n;
const KEY = 1n << 61n;
const PTS_MASK = KEY - 1n;
const H264 = 0x68323634;
export const MAX_VIDEO_PACKET = 4 * 1024 * 1024;
const MAX_CHUNK = 8 * 1024 * 1024;
const MAX_DIMENSION = 8192;
const MAX_PIXELS = 16 * 1024 * 1024;

export type VideoEvent =
  | {
      kind: "session";
      generation: number;
      width: number;
      height: number;
      clientResized: boolean;
    }
  | {
      kind: "packet";
      generation: number;
      config: boolean;
      keyFrame: boolean;
      ptsUs: bigint | null;
      bytes: Buffer;
    };

type Packet = Extract<VideoEvent, { kind: "packet" }>;

export class VideoFramer {
  private readonly header = Buffer.alloc(12);
  private used = 0;
  private codecAccepted = false;
  private generation = 0;
  private closed = false;
  private processing = false;
  private pending?: { event: Packet; used: number };

  private fail(message: string): never {
    this.closed = true;
    this.pending = undefined;
    throw new Error(message);
  }

  push(chunk: Uint8Array, emit: (event: VideoEvent) => void): void {
    if (this.closed) throw new Error("video-framer-closed");
    if (this.processing) this.fail("video-framer-reentrant");
    if (chunk.byteLength > MAX_CHUNK) this.fail("video-chunk-too-large");
    let offset = 0;
    let events = 0;
    const deliver = (event: VideoEvent) => {
      if (++events > 4096) this.fail("video-event-budget-exceeded");
      emit(event);
      if (this.closed) throw new Error("video-framer-closed");
    };
    this.processing = true;
    try {
      while (offset < chunk.byteLength) {
        if (this.pending) {
          const pending = this.pending;
          const size = Math.min(
            pending.event.bytes.length - pending.used,
            chunk.byteLength - offset,
          );
          pending.event.bytes.set(
            chunk.subarray(offset, offset + size),
            pending.used,
          );
          pending.used += size;
          offset += size;
          if (pending.used === pending.event.bytes.length) {
            this.pending = undefined;
            deliver(pending.event);
          }
          continue;
        }
        const required = this.codecAccepted ? 12 : 4;
        const available = chunk.byteLength - offset;
        const size = Math.min(required - this.used, available);
        this.header.set(chunk.subarray(offset, offset + size), this.used);
        this.used += size;
        offset += size;
        if (this.used < required) continue;
        this.used = 0;
        const prefix = this.header.readUInt32BE(0);
        if (!this.codecAccepted) {
          if (prefix === 0) this.fail("video-stream-disabled");
          if (prefix === 1) this.fail("video-stream-configuration-error");
          if (prefix !== H264) this.fail("video-codec-not-supported");
          this.codecAccepted = true;
          continue;
        }
        if ((prefix & 0x80000000) !== 0) {
          if (prefix !== 0x80000000 && prefix !== 0x80000001)
            this.fail("video-invalid-session-flags");
          const width = this.header.readUInt32BE(4);
          const height = this.header.readUInt32BE(8);
          if (
            width < 1 ||
            height < 1 ||
            width > MAX_DIMENSION ||
            height > MAX_DIMENSION ||
            width * height > MAX_PIXELS
          ) {
            this.fail("video-invalid-dimensions");
          }
          deliver({
            kind: "session",
            generation: ++this.generation,
            width,
            height,
            clientResized: prefix === 0x80000001,
          });
          continue;
        }
        if (!this.generation) this.fail("video-session-required");
        const length = this.header.readUInt32BE(8);
        if (length < 1 || length > MAX_VIDEO_PACKET)
          this.fail("video-invalid-packet-length");
        const flags = this.header.readBigUInt64BE(0);
        const config = (flags & CONFIG) !== 0n;
        if (config && flags !== CONFIG) {
          this.fail("video-invalid-config-flags");
        }
        this.pending = {
          used: 0,
          event: {
            kind: "packet",
            generation: this.generation,
            config,
            keyFrame: (flags & KEY) !== 0n,
            ptsUs: config ? null : flags & PTS_MASK,
            bytes: Buffer.alloc(length),
          },
        };
      }
    } catch (error) {
      this.closed = true;
      this.pending = undefined;
      throw error;
    } finally {
      this.processing = false;
    }
  }

  finish(): void {
    if (this.closed) throw new Error("video-framer-closed");
    if (this.processing) this.fail("video-framer-reentrant");
    if (!this.generation || this.used || this.pending)
      this.fail("video-truncated-stream");
    this.closed = true;
  }
}
