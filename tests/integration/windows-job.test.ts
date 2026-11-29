import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { startWindowsJob } from "../../packages/runtime/src/windows-job";
import { verifyWindowsHelper } from "../../packages/runtime/src/windows-helper";
import { resolveWindowsExecutable } from "../../packages/runtime/src/windows-command";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { review } from "../../packages/core/src/approval";
import { Session } from "../../packages/core/src/session";

test(
  "Windows job owns descendants and preserves unrelated processes and argv",
  { skip: process.platform !== "win32", timeout: 45000 },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "vivativo job "));
    const helper = join(root, "job runner.exe");
    const external = spawn(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      { stdio: "ignore", windowsHide: true },
    );
    try {
      await once(external, "spawn");
      const system = process.env.SystemRoot;
      assert.ok(system);
      const compiler = join(
        system,
        "Microsoft.NET",
        "Framework64",
        "v4.0.30319",
        "csc.exe",
      );
      execFileSync(
        compiler,
        [
          "/nologo",
          "/target:exe",
          "/platform:x64",
          "/out:" + helper,
          resolve("packages/runtime/native/windows/JobRunner.cs"),
        ],
        { timeout: 20000 },
      );
      const entry = join(root, "entry point.cjs");
      await writeFile(
        entry,
        [
          "const {spawn} = require('node:child_process');",
          "const child = spawn(process.execPath, ['-e','setInterval(()=>{},1000)'], {stdio:'ignore',windowsHide:true});",
          "child.once('spawn',()=>console.log(JSON.stringify({pid:child.pid,args:process.argv.slice(2)})));",
          "setInterval(()=>{},1000);",
        ].join("\n"),
      );
      const controller = new AbortController();
      const expected = ["two words", 'a"b', "C:\\path with spaces\\", ""];
      let stdout = "";
      const owned = await startWindowsJob(
        helper,
        process.execPath,
        [entry, ...expected],
        root,
        controller.signal,
        (line) => {
          stdout += line;
        },
      );
      let descendant: number | undefined;
      try {
        for (let i = 0; i < 100 && !stdout.includes("\n"); i++) await delay(50);
        const report = JSON.parse(stdout.trim());
        assert.deepEqual(report.args, expected);
        descendant = report.pid;
        assert.ok(descendant && Number.isInteger(descendant));
        process.kill(descendant, 0);
        controller.abort();
        await owned.stop();
        assert.equal(await owned.exit, 130);
        assert.throws(() => process.kill(descendant!, 0), /ESRCH/);
        assert.ok(external.pid);
        process.kill(external.pid, 0);
      } finally {
        await owned.stop();
      }

      const successful = await startWindowsJob(
        helper,
        process.execPath,
        ["-e", "process.exit(7)"],
        root,
        new AbortController().signal,
        () => {},
      );
      try {
        assert.equal(await successful.exit, 7);
      } finally {
        await successful.stop();
      }
    } finally {
      if (external.exitCode === null && external.signalCode === null) {
        const ended = once(external, "close");
        external.kill();
        await ended;
      }
      await rm(root, { recursive: true, force: true });
    }
  },
);

test(
  "Windows build embeds and verifies the shipped native helper",
  { skip: process.platform !== "win32" || process.arch !== "x64" },
  async () => {
    execFileSync(process.execPath, ["scripts/build.mjs"], { timeout: 60000 });
    const extensionRoot = resolve("packages/extension");
    const helper = join(extensionRoot, "dist", "vivativo-job-runner.exe");
    const digest = createHash("sha256")
      .update(await readFile(helper))
      .digest("hex");
    const bundle = await readFile(
      join(extensionRoot, "dist/extension.js"),
      "utf8",
    );
    assert.ok(bundle.includes(digest));
    const verified = await verifyWindowsHelper({
      extensionRoot,
      sha256: digest,
    });
    const owned = await startWindowsJob(
      verified,
      process.execPath,
      ["-e", "process.exit(0)"],
      extensionRoot,
      new AbortController().signal,
      () => {},
    );
    try {
      assert.equal(await owned.exit, 0);
    } finally {
      await owned.stop();
    }

    const source = JSON.stringify({
      version: 1,
      workspace: { name: "Windows service", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "command",
          exec: {
            file: process.execPath,
            args: ["-e", "setInterval(()=>{},1000)"],
          },
        },
      },
    });
    const manifest = parseManifest(source);
    const plan = await review(extensionRoot, manifest, "dev", source);
    const session = new Session(
      extensionRoot,
      manifest,
      "dev",
      () => {},
      () => {},
      {
        windowsRuntime: {
          helper: { extensionRoot, sha256: digest },
          executables: plan.windowsExecutables,
        },
      },
    );
    try {
      await session.start();
      assert.equal(session.states.get("api")?.phase, "ready");
      const first = session.states.get("api")?.process;
      assert.ok(first);
      await session.restart("api");
      assert.equal(await first.exit, 130);
      assert.notEqual(session.states.get("api")?.process, first);
      assert.equal(session.states.get("api")?.phase, "ready");
      const second = session.states.get("api")?.process;
      assert.ok(second);
      await session.stop();
      assert.equal(await second.exit, 130);
      assert.equal(session.states.get("api")?.phase, "stopped");
    } finally {
      await session.stop();
    }

    const missing = new Session(
      extensionRoot,
      manifest,
      "dev",
      () => {},
      () => {},
    );
    await missing.start();
    assert.equal(missing.states.get("api")?.ownership, "external");
    assert.equal(
      missing.states.get("api")?.error,
      "windows-job-helper-unavailable",
    );
    await missing.stop();
  },
);

test(
  "Windows executable resolution excludes implicit cwd and batch launchers",
  { skip: process.platform !== "win32" },
  async () => {
    const target = await resolveWindowsExecutable(process.execPath);
    // The resolver returns the real path; version managers expose a link.
    assert.equal(
      target.path.toLowerCase(),
      (await realpath(process.execPath)).toLowerCase(),
    );
    await assert.rejects(
      resolveWindowsExecutable("pnpm.cmd"),
      /windows-batch-runner-not-supported/,
    );
    await assert.rejects(
      resolveWindowsExecutable("node", { PATH: "." }),
      /windows-executable-not-found/,
    );
    await assert.rejects(
      resolveWindowsExecutable("C:node.exe"),
      /windows-job-executable-required/,
    );
  },
);
