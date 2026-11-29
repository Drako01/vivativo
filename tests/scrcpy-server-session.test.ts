import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionPlan } from "../packages/device-bridge/src/session-plan";
import { SCRCPY_PIN } from "../packages/device-bridge/src/scrcpy-pin";
import {
  remoteHashMatches,
  remoteSessionEnded,
  validateLiveDuration,
  runScrcpyVideo,
  serverLaunchArgs,
} from "../packages/device-bridge/src/server-session";

const identity = { serial: "emulator-5554", avd: "Demo" };

test("server launch uses canonical bounded video-only arguments", () => {
  const plan = sessionPlan(42);
  const args = serverLaunchArgs(identity, plan);
  assert.deepEqual(args.slice(0, 6), [
    "-s",
    identity.serial,
    "shell",
    "timeout",
    "150",
    "env",
  ]);
  assert.ok(args.includes("control=false"));
  assert.ok(args.includes("clipboard_autosync=false"));
  assert.throws(
    () => serverLaunchArgs(identity, { ...plan, remoteFile: "/data/other" }),
    /plan-invalid/,
  );
  assert.throws(
    () => serverLaunchArgs(identity, { ...plan, serverArgs: ["sh"] }),
    /plan-invalid/,
  );
  assert.throws(
    () => serverLaunchArgs({ ...identity, serial: "physical-device" }, plan),
    /plan-invalid/,
  );
});

test("remote hash must identify the exact reviewed server path", () => {
  const path = sessionPlan(42).remoteFile;
  const hash = SCRCPY_PIN.serverSha256;
  assert.equal(remoteHashMatches(hash + "  " + path, path), true);
  assert.equal(remoteHashMatches(hash + "  /data/other", path), false);
  assert.equal(remoteHashMatches("0".repeat(64) + "  " + path, path), false);
  assert.equal(remoteHashMatches(hash + "  " + path + "\nextra", path), false);
});

test("unverified server bytes fail before any ADB execution", async () => {
  await assert.rejects(
    runScrcpyVideo(
      "nonexistent-adb",
      identity,
      Buffer.alloc(1),
      new AbortController().signal,
      async () => assert.fail("unexpected video"),
    ),
    /integrity-mismatch/,
  );
});

test("only explicitly bounded Live View durations are accepted", () => {
  const plan = sessionPlan(42);
  for (const seconds of [120, 600, 1800]) {
    validateLiveDuration(seconds);
    assert.equal(
      serverLaunchArgs(identity, plan, seconds)[4],
      String(seconds + 30),
    );
  }
  for (const seconds of [0, 121, 3600, Infinity, NaN]) {
    assert.throws(
      () => serverLaunchArgs(identity, plan, seconds),
      /scrcpy-duration-not-allowed/,
    );
  }
});

test("a session counts as ended only when its identifier is gone", async () => {
  const listings = [
    "ARGS\napp_process / Server 5.0.1 scid=0000002a\n",
    "",
    "ARGS\napp_process / Server 5.0.1 scid=0000002b\n",
  ];
  assert.equal(
    await remoteSessionEnded(async () => listings.shift()!, "0000002a", 3, 1),
    true,
  );
  assert.equal(
    await remoteSessionEnded(async () => "scid=0000002a", "0000002a", 3, 1),
    false,
  );
  assert.equal(
    await remoteSessionEnded(async () => "", "0000002a", 2, 1),
    false,
  );
  assert.equal(
    await remoteSessionEnded(
      async () => {
        throw new Error("adb-command-failed");
      },
      "0000002a",
      3,
      1,
    ),
    false,
  );
});
