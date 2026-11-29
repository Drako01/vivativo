import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { review } from "../../packages/core/src/approval";
import { Session } from "../../packages/core/src/session";
import { sessionOptions, supervisorMissing } from "./windows-runtime";

test(
  "an existing launcher runs exactly once however many services depend on it",
  { skip: supervisorMissing, timeout: 60000 },
  async () => {
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "vivativo launcher ")),
    );
    await writeFile(
      join(root, "launch.js"),
      "require('fs').appendFileSync(process.argv[2], 'run;')",
    );
    const job = (marker: string, dependsOn: string[] = []) => ({
      kind: "job",
      adapter: "command",
      exec: { file: process.execPath, args: ["./launch.js", marker] },
      dependsOn: dependsOn.map((service) => ({
        service,
        condition: "completed",
      })),
    });
    const source = JSON.stringify({
      version: 1,
      workspace: { name: "launcher", defaultProfile: "dev" },
      profiles: { dev: { services: ["setup", "one", "two", "three"] } },
      services: {
        setup: job("setup.txt"),
        one: job("one.txt", ["setup"]),
        two: job("two.txt", ["setup"]),
        three: job("three.txt", ["setup", "one"]),
      },
    });
    const manifest = parseManifest(source);
    const plan = await review(root, manifest, "dev", source);
    const session = new Session(
      root,
      manifest,
      "dev",
      () => {},
      () => {},
      sessionOptions(plan),
    );
    try {
      const starting = session.start();
      await assert.rejects(session.start(), /operation-in-progress/);
      await starting;
      for (const name of ["setup", "one", "two", "three"]) {
        assert.equal(session.states.get(name)?.error, undefined, name);
        assert.equal(
          await readFile(join(root, name + ".txt"), "utf8"),
          "run;",
          name,
        );
      }
    } finally {
      await session.stop();
      await rm(root, { recursive: true, force: true, maxRetries: 10 });
    }
  },
);
