import { test } from "node:test";
import assert from "node:assert/strict";
import {
  openVideoTunnel,
  parseForwards,
  sessionPlan,
} from "../packages/device-bridge/src/adb-tunnel";
import { readVideo } from "../packages/device-bridge/src/video-reader";
import type { VideoEvent } from "../packages/device-bridge/src/video-framing";

const identity = { serial: "emulator-5554", avd: "Demo" };
const signal = new AbortController().signal;

test("session plan is scoped and read-only", () => {
  const plan = sessionPlan(42);
  assert.equal(plan.remote, "localabstract:scrcpy_0000002a");
  assert.ok(plan.serverArgs.includes("control=false"));
  assert.ok(plan.serverArgs.includes("audio=false"));
  assert.ok(plan.serverArgs.includes("send_device_meta=false"));
  assert.throws(() => sessionPlan(-1), /invalid-session/);
  assert.throws(() => sessionPlan(0x80000000), /invalid-session/);
  assert.deepEqual(parseForwards("emulator-5554 tcp:1234 localabstract:demo"), [
    { serial: "emulator-5554", port: 1234, remote: "localabstract:demo" },
  ]);
});

function fakeTunnel() {
  let remote = "";
  let removed = 0;
  let port = 45678;
  const foreign = "emulator-5556 tcp:12345 localabstract:other";
  const ops = {
    verify: async () => {},
    command: async (_: string, args: string[]) => {
      assert.equal(args[1], identity.serial);
      if (args.includes("--list")) {
        const own = remote
          ? identity.serial + " tcp:" + port + " " + remote
          : "";
        return [foreign, own].filter(Boolean).join("\n");
      }
      if (args.includes("--no-rebind")) {
        remote = args.at(-1)!;
        assert.ok(args.includes("tcp:0"));
        return String(port);
      }
      if (args.includes("--remove")) {
        assert.equal(args.at(-1), "tcp:" + port);
        removed++;
        remote = "";
        return "";
      }
      assert.fail("unexpected ADB command");
    },
  };
  return {
    ops,
    removed: () => removed,
    replacePort: () => {
      port++;
    },
  };
}

test("tunnel cleanup removes only the verified mapping once", async () => {
  const fake = fakeTunnel();
  const lease = await openVideoTunnel("adb", identity, signal, fake.ops);
  assert.equal(lease.host, "127.0.0.1");
  assert.equal(lease.port, 45678);
  await Promise.all([lease.close(), lease.close()]);
  assert.equal(fake.removed(), 1);
});

test("changed mapping is never removed", async () => {
  const fake = fakeTunnel();
  const lease = await openVideoTunnel("adb", identity, signal, fake.ops);
  fake.replacePort();
  await assert.rejects(lease.close(), /ownership-uncertain/);
  assert.equal(fake.removed(), 0);
});

test("video reader handles handshake and awaits sink", async () => {
  const header = Buffer.alloc(12);
  header.writeUInt32BE(0x80000000, 0);
  header.writeUInt32BE(720, 4);
  header.writeUInt32BE(1280, 8);
  async function* source() {
    yield Buffer.from([0]);
    yield Buffer.from("h264");
    yield header;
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
