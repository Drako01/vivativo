import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSinglePid,
  readAppLogcat,
  validApplicationId,
} from "../packages/adapter-android/src/logcat";

const identity = { serial: "emulator-5554", avd: "Demo" };
const signal = new AbortController().signal;

test("validate application identifiers and reject ambiguous PIDs", () => {
  assert.equal(validApplicationId("com.demo_app.debug"), true);
  for (const value of ["", "com", "com.demo;id", "com.1demo", "-com.demo"]) {
    assert.equal(validApplicationId(value), false);
  }
  assert.equal(parseSinglePid("123\n"), "123");
  for (const value of ["", "0", "1 2", "-1", "2147483648"]) {
    assert.throws(() => parseSinglePid(value), /pid-unavailable/);
  }
});

test("capture bounded logs on the approved device and redact secrets", async () => {
  const calls: string[][] = [];
  let verifies = 0;
  const lines = await readAppLogcat("adb", identity, "com.demo", signal, {
    verify: async (_, selected) => {
      assert.deepEqual(selected, identity);
      verifies++;
    },
    command: async (_, args) => {
      calls.push(args);
      return args.includes("pidof")
        ? "123"
        : "normal log\nAuthorization: Bearer private-token";
    },
  });
  assert.equal(verifies, 2);
  assert.equal(calls.length, 3);
  assert.ok(calls.every((args) => args[1] === identity.serial));
  assert.ok(calls[1]?.includes("--pid=123"));
  assert.ok(calls[1]?.includes("200"));
  assert.deepEqual(lines, ["normal log", "Authorization: Bearer [REDACTED]"]);
});

test("discard logs when the application restarts during capture", async () => {
  let queries = 0;
  await assert.rejects(
    readAppLogcat("adb", identity, "com.demo", signal, {
      verify: async () => {},
      command: async (_, args) =>
        args.includes("pidof") ? String(++queries) : "unpublished log",
    }),
    /android-app-pid-changed/,
  );
});

test("invalid application and cancellation never query the device", async () => {
  const ops = {
    verify: async () => {
      assert.fail("unexpected verification");
    },
    command: async () => assert.fail("unexpected command"),
  };
  await assert.rejects(
    readAppLogcat("adb", identity, "com.demo;id", signal, ops),
    /invalid-application-id/,
  );
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    readAppLogcat("adb", identity, "com.demo", controller.signal, ops),
    { name: "AbortError" },
  );
});
