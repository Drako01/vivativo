import type { VideoEvent } from "./video-framing";

export interface StreamReport {
  elapsedMs: number;
  payloadBytes: number;
  mediaPackets: number;
  acknowledgedFrames: number;
  acknowledgedFramesPerSecond: number;
  averageAckMs: number | null;
  maxAckMs: number | null;
  firstAckMs: number | null;
}

export class StreamMetrics {
  private payloadBytes = 0;
  private mediaPackets = 0;
  private acknowledgements = 0;
  private totalAckMs = 0;
  private maxAckMs: number | null = null;
  private firstAckMs: number | null = null;

  constructor(private readonly started: number) {}

  receive(event: VideoEvent): void {
    if (event.kind !== "packet") return;
    this.payloadBytes += event.bytes.byteLength;
    if (!event.config) this.mediaPackets++;
  }

  acknowledge(sent: number, received: number): void {
    if (
      !Number.isFinite(sent) ||
      !Number.isFinite(received) ||
      sent < this.started ||
      received < sent
    )
      throw new Error("stream-metric-clock-invalid");
    if (this.acknowledgements >= this.mediaPackets)
      throw new Error("stream-metric-unexpected-ack");
    const elapsed = received - sent;
    this.acknowledgements++;
    this.totalAckMs += elapsed;
    this.maxAckMs = Math.max(this.maxAckMs ?? 0, elapsed);
    this.firstAckMs ??= received - this.started;
  }

  snapshot(now: number): StreamReport {
    const elapsedMs = Math.max(0, now - this.started);
    return {
      elapsedMs: Math.round(elapsedMs),
      payloadBytes: this.payloadBytes,
      mediaPackets: this.mediaPackets,
      acknowledgedFrames: this.acknowledgements,
      acknowledgedFramesPerSecond: elapsedMs
        ? Math.round((this.acknowledgements * 10000) / elapsedMs) / 10
        : 0,
      averageAckMs: this.acknowledgements
        ? Math.round(this.totalAckMs / this.acknowledgements)
        : null,
      maxAckMs: this.maxAckMs === null ? null : Math.round(this.maxAckMs),
      firstAckMs: this.firstAckMs === null ? null : Math.round(this.firstAckMs),
    };
  }
}
