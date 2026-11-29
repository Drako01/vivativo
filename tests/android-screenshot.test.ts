import { test } from "node:test";
import assert from "node:assert/strict";
import { validateScreenshot } from "../packages/adapter-android/src/screenshot";
import { snapshotHtml } from "../packages/extension/src/snapshot-html";
import { canOfferSnapshot } from "../packages/device-bridge/src/recovery";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=",
  "base64",
);

test("snapshot validation rejects malformed and oversized images", () => {
  validateScreenshot(png);
  assert.throws(() => validateScreenshot(Buffer.alloc(20)), /invalid/);
  assert.throws(() => validateScreenshot(png.subarray(0, -1)), /invalid/);
  const oversized = Buffer.from(png);
  oversized.writeUInt32BE(9000, 16);
  assert.throws(() => validateScreenshot(oversized), /dimensions/);
  assert.throws(
    () => validateScreenshot(Buffer.alloc(12 * 1024 * 1024 + 1)),
    /invalid/,
  );
});

test("snapshot uses a restricted CSP and escapes accessible labels", () => {
  const html = snapshotHtml(png, '<img src="bad">');
  assert.ok(html.includes("default-src 'none'; img-src data:;"));
  assert.ok(html.includes("&lt;img src=&quot;bad&quot;&gt;"));
  assert.ok(html.includes("data:image/png;base64,"));
  assert.ok(!html.includes("<script"));
});

test("snapshot fallback never bypasses uncertain cleanup or integrity failures", () => {
  assert.equal(
    canOfferSnapshot(new Error("preview-decoder-unavailable")),
    true,
  );
  assert.equal(canOfferSnapshot(new Error("scrcpy-video-ended")), true);
  assert.equal(
    canOfferSnapshot(new Error("scrcpy-session-cleanup-unconfirmed")),
    false,
  );
  assert.equal(
    canOfferSnapshot(new Error("scrcpy-remote-integrity-mismatch")),
    false,
  );
});
