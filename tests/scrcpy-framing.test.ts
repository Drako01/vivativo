import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_VIDEO_PACKET,
  VideoFramer,
  type VideoEvent,
} from "../packages/device-bridge/src/video-framing";
import {
  assertPinnedServer,
  SCRCPY_PIN,
} from "../packages/device-bridge/src/scrcpy-pin";

const codec = Buffer.from("h264");
function session(width = 720, height = 1280, resize = false) {
  const header = Buffer.alloc(12);
  header.writeUInt32BE(resize ? 0x80000001 : 0x80000000, 0);
  header.writeUInt32BE(width, 4);
  header.writeUInt32BE(height, 8);
  return header;
}

function media(flags: bigint, bytes: Buffer) {
  const header = Buffer.alloc(12);
  header.writeBigUInt64BE(flags, 0);
  header.writeUInt32BE(bytes.length, 8);
  return Buffer.concat([header, bytes]);
}

test("fragmented H264 transport preserves packets and rotation", () => {
  const config = Buffer.from([0, 0, 0, 1, 103]);
  const frame = Buffer.from([0, 0, 0, 1, 101]);
  const stream = Buffer.concat([
    codec,
    session(),
    media(1n << 62n, config),
    media((1n << 61n) | 123n, frame),
    session(1280, 720, true),
    media(124n, frame),
  ]);
  for (const step of [1, 3, 11, 16, stream.length]) {
    const events: VideoEvent[] = [];
    const framer = new VideoFramer();
    for (let i = 0; i < stream.length; i += step) {
      framer.push(stream.subarray(i, i + step), (e) => events.push(e));
    }
    framer.finish();
    assert.deepEqual(events, [
      {
        kind: "session",
        generation: 1,
        width: 720,
        height: 1280,
        clientResized: false,
      },
      {
        kind: "packet",
        generation: 1,
        config: true,
        keyFrame: false,
        ptsUs: null,
        bytes: config,
      },
      {
        kind: "packet",
        generation: 1,
        config: false,
        keyFrame: true,
        ptsUs: 123n,
        bytes: frame,
      },
      {
        kind: "session",
        generation: 2,
        width: 1280,
        height: 720,
        clientResized: true,
      },
      {
        kind: "packet",
        generation: 2,
        config: false,
        keyFrame: false,
        ptsUs: 124n,
        bytes: frame,
      },
    ]);
  }
});

test("malformed headers close the parser before payload allocation", () => {
  const header = Buffer.alloc(12);
  header.writeUInt32BE(MAX_VIDEO_PACKET + 1, 8);
  const cases: [Buffer, RegExp][] = [
    [Buffer.from("h265"), /codec-not-supported/],
    [Buffer.alloc(4), /stream-disabled/],
    [Buffer.concat([codec, session(0, 1280)]), /invalid-dimensions/],
    [Buffer.concat([codec, session(8192, 8192)]), /invalid-dimensions/],
    [Buffer.concat([codec, header]), /session-required/],
    [Buffer.concat([codec, session(), header]), /invalid-packet-length/],
    [
      Buffer.concat([codec, session(), media(0n, Buffer.alloc(0))]),
      /invalid-packet-length/,
    ],
    [
      Buffer.concat([codec, session(), media((1n << 62n) | 1n, codec)]),
      /invalid-config-flags/,
    ],
  ];
  for (const [bytes, error] of cases) {
    const framer = new VideoFramer();
    assert.throws(() => framer.push(bytes, () => {}), error);
    assert.throws(() => framer.push(codec, () => {}), /framer-closed/);
  }
});

test("EOF detects truncated headers and payloads", () => {
  const stream = Buffer.concat([codec, session(), media(42n, codec)]);
  for (const bytes of [codec, stream.subarray(0, stream.length - 1)]) {
    const framer = new VideoFramer();
    framer.push(bytes, () => {});
    assert.throws(() => framer.finish(), /truncated-stream/);
  }
});

test("scrcpy server integrity pin rejects unreviewed bytes", () => {
  assert.equal(SCRCPY_PIN.version, "5.0.1");
  assert.match(SCRCPY_PIN.serverSha256, /^[a-f0-9]{64}$/);
  assert.throws(() => assertPinnedServer(codec), /integrity-mismatch/);
  assert.throws(
    () => assertPinnedServer(Buffer.alloc(SCRCPY_PIN.serverBytes)),
    /integrity-mismatch/,
  );
});

test("callbacks cannot recursively feed the same parser", () => {
  const framer = new VideoFramer();
  const stream = Buffer.concat([codec, session()]);
  assert.throws(
    () => framer.push(stream, () => framer.push(codec, () => {})),
    /video-framer-reentrant/,
  );
  assert.throws(() => framer.finish(), /framer-closed/);
});
