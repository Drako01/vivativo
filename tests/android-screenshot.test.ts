import { test } from "node:test";
import assert from "node:assert/strict";
import {
  saveScreenshotOnDevice,
  screenshotName,
  validateScreenshot,
  type ScreenshotDevice,
} from "../packages/adapter-android/src/screenshot";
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
  const html = snapshotHtml("a".repeat(32), png, '<img src="bad">');
  assert.throws(() => snapshotHtml("short", png, "x"), /nonce-invalid/);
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

function fakeDevice(fail: (command: string) => boolean = () => false) {
  const commands: string[] = [];
  const device: ScreenshotDevice = {
    verify: async () => {},
    shell: async (args) => {
      const command = args.join(" ");
      commands.push(command);
      if (fail(command)) throw new Error("adb-command-failed");
      return "";
    },
    read: async () => png,
  };
  return { device, commands };
}

const moment = new Date(2026, 0, 2, 3, 4, 5, 6);
const signal = new AbortController().signal;

test("screenshot names are timestamped and safe for the device shell", () => {
  assert.equal(screenshotName(moment), "Vivativo_20260102-030405-006.png");
});

test("a screenshot is saved in the pictures folder and listed", async () => {
  const { device, commands } = fakeDevice();
  const path = "/sdcard/Pictures/Vivativo/Vivativo_20260102-030405-006.png";
  assert.deepEqual(await saveScreenshotOnDevice(device, moment, signal), {
    path,
    indexed: true,
  });
  assert.deepEqual(commands.slice(0, 3), [
    "mkdir -p /sdcard/Pictures/Vivativo",
    "test ! -e " + path,
    "screencap -p " + path,
  ]);
  assert.ok(commands[3]!.endsWith("file://" + path));
});

test("an existing file is never overwritten", async () => {
  const { device, commands } = fakeDevice((c) => c.startsWith("test "));
  await assert.rejects(
    saveScreenshotOnDevice(device, moment, signal),
    /android-screenshot-exists/,
  );
  assert.ok(!commands.some((c) => c.startsWith("screencap")));
});

test("a media library failure is reported without losing the file", async () => {
  const { device } = fakeDevice((c) => c.startsWith("am "));
  assert.equal(
    (await saveScreenshotOnDevice(device, moment, signal)).indexed,
    false,
  );
});

test("an unreadable or invalid saved image fails", async () => {
  const { device } = fakeDevice();
  await assert.rejects(
    saveScreenshotOnDevice(
      { ...device, read: async () => Buffer.alloc(0) },
      moment,
      signal,
    ),
    /android-screenshot-invalid/,
  );
});
