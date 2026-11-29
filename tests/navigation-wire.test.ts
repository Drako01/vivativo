import { test } from "node:test";
import assert from "node:assert/strict";
import {
  encodeKeyPress,
  encodeText,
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
    ["forwardDelete", 112],
    ["left", 21],
    ["right", 22],
    ["up", 19],
    ["down", 20],
    ["tab", 61],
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
      order.push("action" in packet ? packet.action : "scroll");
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

test("typed ASCII uses the pinned text message without clipboard", () => {
  assert.deepEqual([...encodeText({ text: "A" })], [1, 0, 0, 0, 1, 65]);
  assert.deepEqual([...encodeText({ text: " " })], [1, 0, 0, 0, 1, 32]);
  assert.deepEqual(parsePreviewInput({ kind: "text", text: "!" }), {
    kind: "text",
    text: "!",
  });
  // "ç" and "¿" cannot be composed by the pinned server.
  for (const text of ["", "abc", "ç", "¿", "\n", "\0", "😀"]) {
    assert.throws(() => encodeText({ text }), /text-invalid/);
    assert.equal(parsePreviewInput({ kind: "text", text }), undefined);
  }
  assert.equal(
    parsePreviewInput({ kind: "text", text: "x", paste: true }),
    undefined,
  );
  assert.equal(parsePreviewInput({ kind: "key", key: "__proto__" }), undefined);
});

test("typed characters share the serialized gesture and navigation queue", async () => {
  const order: string[] = [];
  const queue = new PreviewInputQueue(
    async (packet) => {
      order.push("action" in packet ? packet.action : "scroll");
    },
    () => assert.fail("unexpected error"),
    async (key) => {
      order.push(key);
    },
    async (text) => {
      order.push(text);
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
  queue.accept({ kind: "text", text: "A" });
  queue.accept({ kind: "key", key: "left" });
  await queue.drain();
  assert.deepEqual(order, ["down", "cancel", "A", "left"]);
});

test("accented letters are sent as length-prefixed UTF-8", () => {
  assert.deepEqual([...encodeText({ text: "ñ" })], [1, 0, 0, 0, 2, 0xc3, 0xb1]);
  assert.deepEqual(parsePreviewInput({ kind: "text", text: "Á" }), {
    kind: "text",
    text: "Á",
  });
});
