import { test } from "node:test";
import assert from "node:assert/strict";
import {
  annexBCodec,
  DecoderWire,
  parsePreviewReply,
} from "../packages/device-bridge/src/decoder-wire";
import type { VideoEvent } from "../packages/device-bridge/src/video-framing";
import { previewHtml } from "../packages/extension/src/preview-html";

const sps = Buffer.from([0, 0, 0, 1, 0x67, 0x42, 0, 0x1f]);
const payload = Buffer.from([0, 0, 1, 0x65]);
const session = (generation: number): VideoEvent => ({
  kind: "session",
  generation,
  width: 720,
  height: 1280,
  clientResized: false,
});
const packet = (
  generation: number,
  keyFrame: boolean,
  config = false,
): VideoEvent => ({
  kind: "packet",
  generation,
  keyFrame,
  config,
  ptsUs: config ? null : 9007199254740993n,
  bytes: config ? sps : payload,
});

test("decoder waits for a keyframe and includes Annex B config", () => {
  const wire = new DecoderWire();
  assert.equal(annexBCodec(sps), "avc1.42001f");
  assert.equal(wire.accept(session(1))?.kind, "session");
  assert.equal(wire.accept(packet(1, false)), undefined);
  assert.equal(wire.accept(packet(1, false, true)), undefined);
  const frame = wire.accept(packet(1, true));
  assert.deepEqual(frame, {
    kind: "frame",
    generation: 1,
    codec: "avc1.42001f",
    timestamp: 0,
    keyFrame: true,
    reset: true,
    data: Buffer.concat([sps, payload]).toString("base64"),
  });
  assert.equal(wire.accept(session(2))?.kind, "session");
  assert.throws(() => wire.accept(packet(1, true)), /generation-invalid/);
  assert.throws(() => wire.accept(packet(2, true)), /sps-missing/);
});

test("webview accepts only fixed acknowledgement messages", () => {
  assert.deepEqual(parsePreviewReply({ kind: "ready" }), { kind: "ready" });
  assert.deepEqual(parsePreviewReply({ kind: "ack", seq: 2 }), {
    kind: "ack",
    seq: 2,
  });
  assert.equal(parsePreviewReply({ kind: "ack", seq: -1 }), undefined);
  assert.equal(parsePreviewReply({ kind: "run", command: "adb" }), undefined);
  assert.equal(
    parsePreviewReply({ kind: "error", detail: "secret" }),
    undefined,
  );
});

test("preview HTML restricts scripts and escapes localized labels", () => {
  const nonce = "a".repeat(32);
  const labels = {
    waiting: "</script><script>unexpected()</script>",
    live: "Live",
    unsupported: "Unsupported",
    failed: "Failed",
    screen: "Screen",
  };
  const html = previewHtml(nonce, labels);
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("script-src 'nonce-" + nonce + "'"));
  assert.ok(!html.includes(labels.waiting));
  assert.ok(html.includes("VideoDecoder.isConfigSupported"));
  assert.throws(() => previewHtml("invalid", labels), /nonce-invalid/);
});
