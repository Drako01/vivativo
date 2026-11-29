import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { serviceImpact } from "../../packages/core/src/reload";
import { review } from "../../packages/core/src/approval";
import { Session } from "../../packages/core/src/session";
import { scan } from "../../packages/scanner/src/scan";
import { proposeManifest } from "../../packages/scanner/src/proposal";
import { freePort } from "./free-port";
import { sessionOptions, supervisorMissing } from "./windows-runtime";

function installed(manager: string) {
  try {
    // The shell is only used to detect the tool for skipping the case.
    execFileSync(manager + " --version", { stdio: "ignore", shell: true });
    return true;
  } catch {
    return false;
  }
}

// On Windows both are `.cmd` launchers, which the product runs through node.
for (const [manager, lockfile] of [
  ["npm", "package-lock.json"],
  ["pnpm", "pnpm-lock.yaml"],
] as const)
  test(
    `the proposed ${manager} dev script starts, keeps native HMR and stops`,
    { skip: supervisorMissing || !installed(manager), timeout: 120000 },
    async () => {
      const base = await realpath(
        await mkdtemp(join(tmpdir(), "vivativo node ")),
      );
      const root = join(base, "my app");
      await mkdir(root);
      const port = await freePort();
      const url = `http://127.0.0.1:${port}/`;
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          name: "fixture",
          private: true,
          scripts: { dev: "node server.js" },
          dependencies: { next: "0.0.0" },
        }),
      );
      await writeFile(join(root, lockfile), "");
      await writeFile(
        join(root, "server.js"),
        `require("http").createServer((q, r) => r.end("ready")).listen(${port}, "127.0.0.1");`,
      );
      const draft = parse(proposeManifest("fixture", await scan(root)));
      // The developer adds the real readiness probe, as the draft requires.
      draft.services["service-1"].health = { type: "http", url };
      const source = stringify(draft);
      const manifest = parseManifest(source);
      const spec = manifest.services["service-1"]!;
      assert.equal(spec.adapter, "nextjs");
      assert.deepEqual(spec.exec, { file: manager, args: ["run", "dev"] });
      assert.equal(spec.watch?.strategy, "native-hmr");
      assert.notEqual(
        serviceImpact(
          { ...spec, watch: { ...spec.watch!, include: ["**/*.js"] } },
          "server.js",
        ),
        "restart",
      );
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
        await session.start();
        assert.equal(session.states.get("service-1")?.error, undefined);
        assert.equal(await (await fetch(url)).text(), "ready");
      } finally {
        await session.stop();
        await rm(base, { recursive: true, force: true, maxRetries: 10 });
      }
      // Stop ends the whole tree the package manager created.
      await assert.rejects(fetch(url));
    },
  );
