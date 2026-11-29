import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseManifest } from "../packages/contracts/src/manifest";
import { review } from "../packages/core/src/approval";
import { readBoundedFile } from "../packages/runtime/src/bounded-file";
import { Session } from "../packages/core/src/session";

const source = JSON.stringify({
  version: 1,
  workspace: { name: "approval", defaultProfile: "dev" },
  profiles: { dev: { services: ["api"] } },
  services: {
    api: {
      adapter: "command",
      cwd: "api",
      exec: { file: "node", args: ["server.js"] },
    },
  },
});

test("approval binds scripts and ancestor metadata", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-approval-"));
  try {
    await mkdir(join(root, "api"));
    const script = join(root, "api", "server.js");
    const lock = join(root, "pnpm-lock.yaml");
    await writeFile(script, "console.log(1)");
    const manifest = parseManifest(source);
    const digest = async () => {
      return (await review(root, manifest, "dev", source)).digest;
    };
    const first = await digest();
    assert.equal(await digest(), first);
    await writeFile(script, "console.log(2)");
    const second = await digest();
    assert.notEqual(first, second);
    await writeFile(lock, "lockfileVersion: '9.0'");
    const third = await digest();
    assert.notEqual(second, third);
    await writeFile(join(root, "api", "package.json"), "{}");
    assert.notEqual(await digest(), third);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("bounded evidence rejects oversized files and directories", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-evidence-"));
  try {
    await writeFile(join(root, "large"), "12345");
    await assert.rejects(readBoundedFile(root, "large", 4));
    await assert.rejects(readBoundedFile(root, ".", 100));
    assert.equal((await readBoundedFile(root, "large", 5)).toString(), "12345");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("session never spawns when approval is invalidated", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-revoked-"));
  try {
    await mkdir(join(root, "api"));
    const manifest = parseManifest(source);
    const session = new Session(
      root,
      manifest,
      "dev",
      () => {},
      () => {},
      {
        assertApproved: async () => {
          throw new Error("approval-invalidated");
        },
      },
    );
    await session.start();
    const state = session.states.get("api");
    assert.equal(state?.phase, "failed");
    assert.equal(state?.ownership, "external");
    assert.equal(state?.error, "approval-invalidated");
    assert.equal(state?.process, undefined);
    await session.stop();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
