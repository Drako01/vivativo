import { test } from "node:test";
import assert from "node:assert/strict";
import {
  encodeKeyPress,
  type PreviewKey,
} from "../packages/device-bridge/src/navigation-wire";
import {
  parsePreviewInput,
  PreviewInputQueue,
} from "../packages/device-bridge/src/preview-input";

test("key presses encode complete down and up messages", () => {
  const keys = [
    ["back", 4],
    ["home", 3],
    ["overview", 187],
    ["enter", 66],
    ["delete", 67],
  ] as const;
  for (const [key, code] of keys) {
    const bytes = encodeKeyPress({ key });
    assert.equal(bytes.length, 28);
    assert.deepEqual([...bytes.subarray(0, 2)], [0, 0]);
    assert.equal(bytes.readUInt32BE(2), code);
    assert.deepEqual([...bytes.subarray(14, 16)], [0, 1]);
    assert.equal(bytes.readUInt32BE(16), code);
    assert.equal(bytes.readUInt32BE(20), 0);
    assert.equal(bytes.readUInt32BE(24), 0);
  }
  assert.throws(
    () => encodeKeyPress({ key: "shell" as PreviewKey }),
    /key-invalid/,
  );
});

test("navigation requests accept only named keys", () => {
  assert.deepEqual(parsePreviewInput({ kind: "key", key: "home" }), {
    kind: "key",
    key: "home",
  });
  assert.equal(parsePreviewInput({ kind: "key", key: "shell" }), undefined);
  assert.equal(
    parsePreviewInput({ kind: "key", key: "home", text: "secret" }),
    undefined,
  );
});

test("navigation cancels a gesture before key dispatch", async () => {
  const order: string[] = [];
  const queue = new PreviewInputQueue(
    async (packet) => {
      order.push(packet.action);
    },
    () => assert.fail("unexpected error"),
    async (key) => {
      order.push(key);
    },
  );
  queue.setFrame({ generation: 1, width: 400, height: 800 });
  queue.accept({
    kind: "touch",
    action: "down",
    generation: 1,
    x: 200,
    y: 400,
    width: 400,
    height: 800,
  });
  queue.accept({ kind: "key", key: "home" });
  await queue.drain();
  assert.deepEqual(order, ["down", "cancel", "home"]);
});
