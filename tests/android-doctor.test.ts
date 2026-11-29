import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { androidDoctor } from "../packages/adapter-android/src/doctor";
import { lineSink } from "../packages/adapter-android/src/logcat-stream";
import { describeError } from "../packages/contracts/src/errors";

test("every finding of the doctor has an explanation", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-doctor-"));
  try {
    const checks = await androidDoctor(
      root,
      { runTools: false, env: { LOCALAPPDATA: root } },
      new AbortController().signal,
    );
    assert.ok(checks.length >= 5);
    for (const check of checks) {
      if (check.status === "ok") continue;
      assert.notEqual(
        describeError(new Error(check.code)).code,
        "unexpected-error",
        check.id,
      );
    }
    // Without trust no SDK tool is executed.
    for (const check of checks)
      if (["virtualDevices", "connectedDevices"].includes(check.id))
        assert.equal(check.status, "skipped");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("live log lines are split, redacted and rate limited", () => {
  const lines: string[] = [];
  let time = 1000;
  const sink = lineSink((line) => lines.push(line), {
    perSecond: 2,
    now: () => time,
  });
  sink("first\r\nsec");
  assert.deepEqual(lines, ["first"]);
  sink("ond password=hunter2\nthird\nfourth\n");
  assert.equal(lines.length, 2);
  assert.ok(!lines.join().includes("hunter2"));
  time = 2000;
  sink("fifth\n");
  assert.deepEqual(lines.slice(2), ["… 2 lines omitted", "fifth"]);
  sink("x".repeat(10000));
  sink("\n");
  assert.ok(lines.at(-1)!.length <= 4096);
});
