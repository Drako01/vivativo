import type { VideoEvent } from "./video-framing";

export interface StreamReport {
  elapsedMs: number;
  payloadBytes: number;
  /** Average video payload received, in kilobits per second. */
  payloadKbps: number;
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
      payloadKbps: elapsedMs
        ? Math.round((this.payloadBytes * 8) / elapsedMs)
        : 0,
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

export interface HostCost {
  /** CPU time of the extension host process, as a share of one core. */
  hostCpuPercent: number;
  /** Change in the extension host resident memory. */
  hostMemoryDeltaMb: number;
}

/**
 * Cost on the extension host while streaming. It excludes the Webview process
 * that decodes the video and includes any other work of the extension host.
 */
export function measureHost(
  read: () => { cpuMicros: number; rss: number; now: number } = () => {
    const cpu = process.cpuUsage();
    return {
      cpuMicros: cpu.user + cpu.system,
      rss: process.memoryUsage.rss(),
      now: performance.now(),
    };
  },
): () => HostCost {
  const start = read();
  return () => {
    const end = read();
    const elapsed = end.now - start.now;
    return {
      hostCpuPercent: elapsed
        ? Math.round((end.cpuMicros - start.cpuMicros) / elapsed) / 10
        : 0,
      hostMemoryDeltaMb: Math.round((end.rss - start.rss) / 1048576),
    };
  };
}
