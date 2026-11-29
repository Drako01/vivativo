import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { once } from "node:events";
import { sessionPlan } from "../packages/device-bridge/src/session-plan";
import {
  adbRequest,
  adbServer,
  openDeviceSocket,
} from "../packages/device-bridge/src/adb-server";
import {
  readVideo,
  readDeviceVideo,
} from "../packages/device-bridge/src/video-reader";
import type { VideoEvent } from "../packages/device-bridge/src/video-framing";

const identity = { serial: "emulator-5554", avd: "Demo" };
const signal = new AbortController().signal;

test("session plan is scoped and read-only", () => {
  const plan = sessionPlan(42);
  assert.equal(plan.socketName, "scrcpy_0000002a");
  assert.ok(plan.serverArgs.includes("control=false"));
  assert.ok(plan.serverArgs.includes("audio=false"));
  assert.ok(plan.serverArgs.includes("send_device_meta=false"));
  assert.throws(() => sessionPlan(-1), /invalid-session/);
  assert.throws(() => sessionPlan(0x80000000), /invalid-session/);
});

test("only the default local ADB server is used", () => {
  assert.deepEqual(adbServer({}), { host: "127.0.0.1", port: 5037 });
  assert.equal(adbServer({ ANDROID_ADB_SERVER_PORT: "6000" }).port, 6000);
  for (const env of [
    { ADB_SERVER_SOCKET: "tcp:remote:5037" },
    { ANDROID_ADB_SERVER_ADDRESS: "10.0.0.1" },
    { ANDROID_ADB_SERVER_PORT: "70000" },
  ])
    assert.throws(() => adbServer(env), /custom-adb-server/);
  assert.equal(adbRequest("host:version").toString(), "000chost:version");
});

function sessionHeader() {
  const header = Buffer.alloc(12);
  header.writeUInt32BE(0x80000000, 0);
  header.writeUInt32BE(720, 4);
  header.writeUInt32BE(1280, 8);
  return Buffer.concat([Buffer.from("h264"), header]);
}

/** A fake ADB server; `replies` answers the two smart socket requests. */
async function fakeAdb(replies: [string, string], payload?: Buffer) {
  const requests: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    let step = 0;
    socket.on("data", (data) => {
      requests.push(data.subarray(4).toString());
      const reply = replies[step++]!;
      // The stream starts in the same packet as the last reply.
      if (step === 2 && payload) {
        socket.end(Buffer.concat([Buffer.from(reply), payload]));
      } else socket.write(reply);
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    requests,
    address: {
      host: "127.0.0.1" as const,
      port: (server.address() as AddressInfo).port,
    },
    close: () => {
      for (const socket of sockets) socket.destroy();
      server.close();
    },
  };
}

test("the device socket opens without a forward and keeps every byte", async () => {
  const fake = await fakeAdb(
    ["OKAY", "OKAY"],
    Buffer.concat([Buffer.from([0]), sessionHeader()]),
  );
  try {
    const events: VideoEvent[] = [];
    await readDeviceVideo(
      (current) =>
        openDeviceSocket(
          identity.serial,
          "scrcpy_0000002a",
          current,
          fake.address,
        ),
      signal,
      async (event) => {
        events.push(event);
      },
    );
    assert.deepEqual(fake.requests, [
      "host:transport:emulator-5554",
      "localabstract:scrcpy_0000002a",
    ]);
    assert.equal(events[0]?.kind, "session");
  } finally {
    fake.close();
  }
});

test("a missing device socket and unexpected replies fail closed", async () => {
  for (const [replies, code] of [
    [["OKAY", "FAIL0000"], /socket-not-ready/],
    [["FAIL0000", "OKAY"], /socket-not-ready/],
    [["WHAT", "OKAY"], /adb-protocol/],
  ] as const) {
    const fake = await fakeAdb([...replies]);
    try {
      await assert.rejects(
        openDeviceSocket(identity.serial, "scrcpy_1", signal, fake.address),
        code,
      );
    } finally {
      fake.close();
    }
  }
  await assert.rejects(
    openDeviceSocket("device-1", "scrcpy_1", signal),
    /emulator-required/,
  );
  await assert.rejects(
    openDeviceSocket(identity.serial, "a;rm", signal),
    /invalid-session/,
  );
  const aborted = AbortSignal.abort(new Error("stop"));
  await assert.rejects(
    openDeviceSocket(identity.serial, "scrcpy_1", aborted),
    /stop/,
  );
});

test("video reader handles handshake and awaits sink", async () => {
  async function* source() {
    yield Buffer.from([0]);
    yield sessionHeader();
  }
  const events: VideoEvent[] = [];
  await readVideo(source(), signal, async (event) => {
    events.push(event);
  });
  assert.equal(events.length, 1);
  assert.equal(events[0]?.kind, "session");
  async function* invalid() {
    yield Buffer.from([1]);
  }
  await assert.rejects(
    readVideo(invalid(), signal, async () => {}),
    /invalid-dummy-byte/,
  );
});
