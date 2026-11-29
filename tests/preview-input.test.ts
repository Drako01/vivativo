import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parsePreviewInput,
  PreviewInputQueue,
  type PreviewInput,
} from "../packages/device-bridge/src/preview-input";
import {
  encodeScroll,
  type ScrollPacket,
  type TouchPacket,
} from "../packages/device-bridge/src/gesture";

const down = {
  kind: "touch",
  action: "down",
  generation: 1,
  x: 500,
  y: 500,
  width: 1000,
  height: 1000,
} as const;

test("touch protocol rejects extra fields and invalid geometry", () => {
  assert.deepEqual(parsePreviewInput(down), down);
  assert.equal(parsePreviewInput({ ...down, command: "adb" }), undefined);
  assert.equal(parsePreviewInput({ ...down, width: Infinity }), undefined);
  assert.equal(parsePreviewInput({ ...down, x: NaN }), undefined);
  assert.equal(parsePreviewInput({ ...down, action: "shell" }), undefined);
  assert.deepEqual(parsePreviewInput({ kind: "cancelTouch" }), {
    kind: "cancelTouch",
  });
});

test("queue preserves ordering and rejects stale generations", async () => {
  const packets: TouchPacket[] = [];
  const queue = new PreviewInputQueue(
    async (packet) => {
      assert.ok("action" in packet);
      packets.push(packet);
    },
    () => assert.fail("unexpected failure"),
  );
  queue.setFrame({ generation: 1, width: 400, height: 800 });
  queue.accept(down);
  queue.accept({ ...down, action: "move", y: 600 });
  queue.setFrame({ generation: 2, width: 800, height: 400 });
  queue.accept({ ...down, action: "up" });
  await queue.drain();
  assert.deepEqual(
    packets.map((packet) => packet.action),
    ["down", "move", "cancel"],
  );
  assert.deepEqual(packets[0]?.point, { x: 200, y: 400 });
});

test("queue fails closed on input flood", async () => {
  let failures = 0;
  const queue = new PreviewInputQueue(
    async () => {},
    () => {
      failures++;
    },
  );
  queue.setFrame({ generation: 1, width: 400, height: 800 });
  queue.accept(down);
  const move: PreviewInput = { ...down, action: "move" };
  for (let i = 0; i < 32; i++) queue.accept(move);
  await queue.drain();
  assert.equal(failures, 1);
});

const wheel = {
  kind: "scroll",
  generation: 1,
  x: 500,
  y: 500,
  width: 1000,
  height: 1000,
  dx: 0,
  dy: -2,
} as const;

test("wheel messages are exact and bounded", () => {
  assert.deepEqual(parsePreviewInput(wheel), wheel);
  assert.equal(parsePreviewInput({ ...wheel, dy: 17 }), undefined);
  assert.equal(parsePreviewInput({ ...wheel, dx: NaN }), undefined);
  assert.equal(parsePreviewInput({ ...wheel, command: "x" }), undefined);
});

test("scroll encodes the pinned fixed-point message", () => {
  const bytes = encodeScroll({
    scroll: { x: 16, y: -4 },
    point: { x: 10, y: 20 },
    frame: { generation: 1, width: 576, height: 1280 },
  });
  assert.equal(bytes.length, 21);
  assert.equal(bytes[0], 3);
  assert.equal(bytes.readUInt32BE(1), 10);
  assert.equal(bytes.readUInt32BE(5), 20);
  assert.equal(bytes.readUInt16BE(9), 576);
  assert.equal(bytes.readUInt16BE(11), 1280);
  assert.equal(bytes.readInt16BE(13), 32767);
  assert.equal(bytes.readInt16BE(15), -8192);
  assert.equal(bytes.readUInt32BE(17), 0);
  assert.throws(
    () =>
      encodeScroll({
        scroll: { x: 0, y: 99 },
        point: { x: 0, y: 0 },
        frame: { generation: 1, width: 1, height: 1 },
      }),
    /gesture-packet-invalid/,
  );
});

test("scroll is dropped while touching and never overflows the queue", async () => {
  const sent: (TouchPacket | ScrollPacket)[] = [];
  const queue = new PreviewInputQueue(
    async (packet) => {
      sent.push(packet);
    },
    () => assert.fail("unexpected failure"),
  );
  queue.setFrame({ generation: 1, width: 400, height: 800 });
  queue.accept(down);
  queue.accept(wheel);
  queue.accept({ ...down, action: "up" });
  for (let i = 0; i < 100; i++) queue.accept(wheel);
  queue.accept({ ...wheel, generation: 2 });
  await queue.drain();
  assert.ok(sent.length > 2 && sent.length <= 8);
  assert.ok(sent.slice(0, 2).every((packet) => "action" in packet));
  assert.ok(sent.slice(2).every((packet) => "scroll" in packet));
});
