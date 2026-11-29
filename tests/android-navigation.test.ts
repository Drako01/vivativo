import { test } from "node:test";
import assert from "node:assert/strict";
import {
  navigateAndroid,
  navigationArgs,
  type Navigation,
} from "../packages/adapter-android/src/navigation";
import {
  encodeTouch,
  GestureTracker,
} from "../packages/device-bridge/src/gesture";

const device = { serial: "emulator-5554", avd: "Demo" };
const signal = new AbortController().signal;

test("navigation is restricted to named keys on emulators", () => {
  assert.deepEqual(navigationArgs(device, "back"), [
    "-s",
    device.serial,
    "shell",
    "input",
    "keyevent",
    "KEYCODE_BACK",
  ]);
  assert.equal(navigationArgs(device, "home").at(-1), "KEYCODE_HOME");
  assert.equal(navigationArgs(device, "overview").at(-1), "KEYCODE_APP_SWITCH");
  assert.throws(
    () => navigationArgs(device, "shell" as Navigation),
    /action-invalid/,
  );
  assert.throws(
    () => navigationArgs({ ...device, serial: "physical" }, "home"),
    /emulator-required/,
  );
});

test("navigation verifies approval immediately before dispatch", async () => {
  const order: string[] = [];
  const ops = {
    verify: async () => {
      order.push("verify");
    },
    command: async (_: string, args: string[]) => {
      assert.equal(args.at(-1), "KEYCODE_HOME");
      order.push("command");
      return "";
    },
  };
  await navigateAndroid(
    "adb",
    device,
    "home",
    signal,
    async () => {
      order.push("approve");
    },
    ops,
  );
  assert.deepEqual(order, ["verify", "approve", "command", "verify"]);
  order.length = 0;
  await assert.rejects(
    navigateAndroid(
      "adb",
      device,
      "home",
      signal,
      async () => {
        throw new Error("approval-changed");
      },
      ops,
    ),
    /approval-changed/,
  );
  assert.deepEqual(order, ["verify"]);
});

test("gesture rejects stale frames and cancels on rotation", () => {
  const tracker = new GestureTracker();
  const viewport = { width: 1000, height: 1000 };
  tracker.setFrame({ generation: 1, width: 400, height: 800 });
  assert.equal(
    tracker.accept("down", 1, { x: 5, y: 500 }, viewport),
    undefined,
  );
  const down = tracker.accept("down", 1, { x: 500, y: 500 }, viewport);
  assert.ok(down);
  assert.deepEqual(down.point, { x: 200, y: 400 });
  const bytes = encodeTouch(down);
  assert.equal(bytes.length, 32);
  assert.equal(bytes[0], 2);
  assert.equal(bytes.readUInt32BE(10), 200);
  assert.equal(bytes.readUInt16BE(20), 800);
  assert.equal(bytes.readUInt16BE(22), 65535);
  const cancel = tracker.setFrame({ generation: 2, width: 800, height: 400 });
  assert.ok(cancel);
  assert.equal(cancel.action, "cancel");
  assert.equal(cancel.frame.generation, 1);
  assert.equal(encodeTouch(cancel)[1], 3);
  assert.equal(
    tracker.accept("up", 1, { x: 500, y: 500 }, viewport),
    undefined,
  );
  assert.equal(tracker.cancel(), undefined);
});

test("drag leaving image cancels instead of clamping coordinates", () => {
  const tracker = new GestureTracker();
  const viewport = { width: 1000, height: 1000 };
  tracker.setFrame({ generation: 1, width: 400, height: 800 });
  const down = tracker.accept("down", 1, { x: 500, y: 500 }, viewport);
  assert.ok(down);
  const move = tracker.accept("move", 1, { x: 600, y: 600 }, viewport);
  assert.ok(move);
  assert.equal(
    tracker.accept("move", 1, { x: 5, y: 500 }, viewport)?.action,
    "cancel",
  );
  assert.throws(
    () => encodeTouch({ ...down, point: { x: -1, y: 0 } }),
    /packet-invalid/,
  );
});
