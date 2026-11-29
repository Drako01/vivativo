import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { probe, waitHealthy } from "../packages/runtime/src/health";
import { endpoints } from "../packages/runtime/src/ports";
import { review } from "../packages/core/src/approval";
import {
  parseManifest,
  serviceSchema,
} from "../packages/contracts/src/manifest";

const node = (script: string) => ({
  type: "command" as const,
  exec: { file: process.execPath, args: ["-e", script] },
});
const signal = () => new AbortController().signal;

test("only a zero exit status in the service folder is healthy", async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "vivativo-probe-")));
  try {
    const needsFile = node("require('fs').accessSync('ready')");
    assert.equal(await probe(needsFile, signal(), cwd), false);
    setTimeout(() => void writeFile(join(cwd, "ready"), ""), 200);
    await waitHealthy(needsFile, 15000, signal(), cwd);
    await assert.rejects(
      probe(needsFile, signal()),
      /command-probe-requires-cwd/,
    );
    assert.deepEqual(endpoints(needsFile), []);
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("a hanging check respects the timeout and cancellation", async () => {
  const hanging = node("setInterval(()=>{},1000)");
  await assert.rejects(
    waitHealthy(hanging, 400, signal(), process.cwd()),
    /readiness-timeout/,
  );
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 100);
  await assert.rejects(
    waitHealthy(hanging, 15000, controller.signal, process.cwd()),
    { name: "AbortError" },
  );
});

test("attached services cannot declare command checks", () => {
  for (const health of [node(""), { all: [node("")] }])
    assert.equal(
      serviceSchema.safeParse({ adapter: "command", mode: "attach", health })
        .success,
      false,
    );
});

test("approval is bound to the script a health check runs", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-probe-"));
  try {
    await writeFile(join(root, "check.js"), "process.exit(0)");
    const source = JSON.stringify({
      version: 1,
      workspace: { name: "p", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "command",
          exec: { file: process.execPath, args: [] },
          health: {
            type: "command",
            exec: { file: process.execPath, args: ["check.js"] },
          },
        },
      },
    });
    const digest = async () =>
      (await review(root, parseManifest(source), "dev", source)).digest;
    const first = await digest();
    await writeFile(join(root, "check.js"), "process.exit(1)");
    assert.notEqual(await digest(), first);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
