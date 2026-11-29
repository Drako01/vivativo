import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parsePreviewInput,
  PreviewInputQueue,
  type PreviewInput,
} from "../packages/device-bridge/src/preview-input";
import type { TouchPacket } from "../packages/device-bridge/src/gesture";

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
