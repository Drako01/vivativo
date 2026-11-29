import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, createServer, type Socket } from "node:net";
import { once } from "node:events";
import { sessionPlan } from "../packages/device-bridge/src/session-plan";
import { serverLaunchArgs } from "../packages/device-bridge/src/server-session";
import {
  readDeviceVideo,
  type ControlSender,
} from "../packages/device-bridge/src/video-reader";

test("interactive server plan is explicit and still disables clipboard", () => {
  const identity = { serial: "emulator-5554", avd: "Demo" };
  const plan = sessionPlan(42, true);
  assert.ok(serverLaunchArgs(identity, plan).includes("control=true"));
  assert.ok(plan.serverArgs.includes("audio=false"));
  assert.ok(plan.serverArgs.includes("clipboard_autosync=false"));
  assert.ok(sessionPlan(42).serverArgs.includes("control=false"));
  assert.throws(
    () => serverLaunchArgs(identity, { ...plan, control: false }),
    /plan-invalid/,
  );
});

test("control connects after dummy byte and sends touch and text packets", async () => {
  const sockets = new Set<Socket>();
  let video: Socket | undefined;
  let control: Socket | undefined;
  const received: Buffer[] = [];
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    if (!video) {
      video = socket;
      socket.write(Buffer.from([0]));
      return;
    }
    control = socket;
    const session = Buffer.alloc(12);
    session.writeUInt32BE(0x80000000, 0);
    session.writeUInt32BE(720, 4);
    session.writeUInt32BE(1280, 8);
    video.write(Buffer.concat([Buffer.from("h264"), session]));
    socket.on("data", (bytes) => {
      received.push(bytes);
      if (Buffer.concat(received).length >= 38) video?.end();
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const signal = AbortSignal.timeout(5000);
    let send: ControlSender | undefined;
    await readDeviceVideo(
      async () => {
        const socket = connect({ host: "127.0.0.1", port: address.port });
        await once(socket, "connect");
        return socket;
      },
      signal,
      async (event) => {
        assert.equal(event.kind, "session");
        assert.ok(send);
        await send({
          action: "down",
          point: { x: 12, y: 34 },
          frame: { generation: 1, width: 720, height: 1280 },
        });
        await send({ text: "A" });
      },
      {
        onControl: async (sender) => {
          send = sender;
        },
      },
    );
    assert.ok(control);
    const bytes = Buffer.concat(received);
    assert.equal(bytes.length, 38);
    assert.deepEqual([...bytes.subarray(32)], [1, 0, 0, 0, 1, 65]);
    assert.equal(bytes[0], 2);
    assert.equal(bytes.readUInt32BE(10), 12);
    assert.equal(bytes.readUInt32BE(14), 34);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
