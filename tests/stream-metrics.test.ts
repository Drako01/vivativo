import { test } from "node:test";
import assert from "node:assert/strict";
import {
  measureHost,
  StreamMetrics,
} from "../packages/device-bridge/src/stream-metrics";
import { canOfferPreviewRetry } from "../packages/device-bridge/src/recovery";
import type { VideoEvent } from "../packages/device-bridge/src/video-framing";

function packet(config: boolean, size: number): VideoEvent {
  return {
    kind: "packet",
    generation: 1,
    config,
    keyFrame: !config,
    ptsUs: config ? null : 0n,
    bytes: Buffer.alloc(size),
  };
}

test("empty metrics distinguish absent latency from zero", () => {
  const metrics = new StreamMetrics(100);
  assert.deepEqual(metrics.snapshot(100), {
    elapsedMs: 0,
    payloadBytes: 0,
    payloadKbps: 0,
    mediaPackets: 0,
    acknowledgedFrames: 0,
    acknowledgedFramesPerSecond: 0,
    averageAckMs: null,
    maxAckMs: null,
    firstAckMs: null,
  });
});

test("metrics separate config bytes, media and acknowledged frames", () => {
  const metrics = new StreamMetrics(100);
  metrics.receive(packet(true, 20));
  metrics.receive(packet(false, 100));
  metrics.acknowledge(200, 220);
  metrics.receive(packet(false, 200));
  metrics.acknowledge(300, 340);
  metrics.receive(packet(false, 50));
  assert.deepEqual(metrics.snapshot(1100), {
    elapsedMs: 1000,
    payloadBytes: 370,
    payloadKbps: 3,
    mediaPackets: 3,
    acknowledgedFrames: 2,
    acknowledgedFramesPerSecond: 2,
    averageAckMs: 30,
    maxAckMs: 40,
    firstAckMs: 120,
  });
});

test("metrics reject impossible clock order and unsolicited acknowledgements", () => {
  const metrics = new StreamMetrics(100);
  assert.throws(() => metrics.acknowledge(100, 110), /unexpected-ack/);
  metrics.receive(packet(false, 1));
  assert.throws(() => metrics.acknowledge(120, 110), /clock-invalid/);
});

test("recovery offers fresh approval only for known transport errors", () => {
  assert.equal(canOfferPreviewRetry(new Error("scrcpy-video-ended")), true);
  assert.equal(
    canOfferPreviewRetry(new Error("scrcpy-control-disconnected")),
    true,
  );
  for (const reason of [
    "scrcpy-session-cleanup-unconfirmed",
    "scrcpy-remote-integrity-mismatch",
    "preview-decoder-unavailable",
    "preview-input-failed",
    "approved-device-not-available",
  ])
    assert.equal(canOfferPreviewRetry(new Error(reason)), false);
  assert.equal(canOfferPreviewRetry("scrcpy-video-ended"), false);
});

test("host cost is measured between two readings", () => {
  const readings = [
    { cpuMicros: 1_000_000, rss: 100 * 1048576, now: 0 },
    { cpuMicros: 1_500_000, rss: 130 * 1048576, now: 2000 },
  ];
  const stop = measureHost(() => readings.shift()!);
  assert.deepEqual(stop(), { hostCpuPercent: 25, hostMemoryDeltaMb: 30 });
});
