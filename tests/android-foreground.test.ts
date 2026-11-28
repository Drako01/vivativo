import { test } from "node:test";
import assert from "node:assert/strict";
import {
  resumedPackages,
  waitForeground,
} from "../packages/adapter-android/src/foreground";

test("recognize resumed activity and ignore history records", () => {
  const text = [
    "Hist #0: ActivityRecord{abc u0 com.other/.Main t1}",
    "topResumedActivity=ActivityRecord{123 u0 com.demo/.Main t42}",
    "mResumedActivity: ActivityRecord{123 u0 com.demo/.Main t42}",
  ].join("\n");
  assert.deepEqual(resumedPackages(text), ["com.demo"]);
  assert.deepEqual(resumedPackages("mResumedActivity: null"), []);
});

test("verify foreground only after the expected package resumes", async () => {
  let calls = 0;
  await waitForeground(
    "com.demo",
    async () => {
      calls++;
      const pkg = calls === 1 ? "com.other" : "com.demo";
      return "mResumedActivity: ActivityRecord{abc u0 " + pkg + "/.Main t1}";
    },
    3000,
    new AbortController().signal,
  );
  assert.equal(calls, 2);
});

test("a launched but non-resumed app times out", async () => {
  await assert.rejects(
    waitForeground(
      "com.demo",
      async () => "mResumedActivity: null",
      20,
      new AbortController().signal,
    ),
    /android-foreground-timeout/,
  );
});

test("foreground verification respects cancellation", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    waitForeground("com.demo", async () => "", 1000, controller.signal),
    { name: "AbortError" },
  );
});
