import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatEntry, ServiceLogs } from "../packages/core/src/service-logs";
import { RotatingLog } from "../packages/runtime/src/rotating-log";

test("lines are correlated across services and launch attempts", () => {
  const emitted: string[] = [];
  const logs = new ServiceLogs(
    (entry) => emitted.push(formatEntry(entry)),
    undefined,
    () => Date.UTC(2026, 0, 1),
  );
  logs.startAttempt("api");
  logs.startAttempt("db");
  logs.write("api", "listen");
  logs.write("db", "ready\r\n");
  logs.write("api", "ing on 3000\npassword=hunter2\npartial");
  logs.startAttempt("api");
  logs.note("api", "restarted");
  assert.deepEqual(
    logs.entries().map((e) => `${e.service}:${e.attempt} ${e.line}`),
    [
      "db:1 ready",
      "api:1 listening on 3000",
      "api:1 password=[REDACTED]",
      "api:1 partial",
      "api:2 restarted",
    ],
  );
  assert.equal(emitted[0], "2026-01-01T00:00:00.000Z #1 [db:1] ready");
  assert.equal(logs.entries("db").length, 1);
});

test("a noisy service only discards its own history", () => {
  const logs = new ServiceLogs(undefined, { lines: 3, bytes: 1000 });
  logs.note("quiet", "keep me");
  for (let i = 0; i < 10; i++) logs.write("noisy", `line ${i}\n`);
  assert.equal(logs.entries("quiet").length, 1);
  assert.deepEqual(
    logs.entries("noisy").map((e) => e.line),
    ["line 7", "line 8", "line 9"],
  );
});

test("the log file rotates by size and keeps a fixed number of files", async () => {
  const folder = await mkdtemp(join(tmpdir(), "vivativo-logs-"));
  try {
    const file = new RotatingLog(
      folder,
      (error) => assert.fail(String(error)),
      {
        maxBytes: 40,
        files: 3,
      },
    );
    for (let i = 0; i < 30; i++) file.append(`entry number ${i}`);
    await file.settle();
    const names = (await readdir(folder)).sort();
    assert.ok(names.length <= 3);
    assert.ok(names.includes("vivativo.1.log"));
    let all = "";
    for (const name of names) all += await readFile(join(folder, name), "utf8");
    assert.ok(all.includes("entry number 29"));
    assert.ok(!all.includes("entry number 0\n"));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a write failure is reported once and stops file logging", async () => {
  const folder = await mkdtemp(join(tmpdir(), "vivativo-logs-"));
  try {
    const blocked = join(folder, "not-a-folder");
    await writeFile(blocked, "");
    let failures = 0;
    const file = new RotatingLog(blocked, () => failures++);
    file.append("one");
    await file.settle();
    file.append("two");
    await file.settle();
    assert.equal(failures, 1);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
