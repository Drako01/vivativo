import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { Session } from "../../packages/core/src/session";
import { review } from "../../packages/core/src/approval";

function hasGo() {
  try {
    execFileSync("go", ["version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}
// On Windows this needs the supervisor produced by `pnpm build`.
const extensionRoot = resolve("packages/extension");
const helper = join(extensionRoot, "dist/vivativo-job-runner.exe");
const skip = !hasGo() || (process.platform === "win32" && !existsSync(helper));

const program = (port: number, version: string) => `package main

import (
	"fmt"
	"net/http"
)

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, "${version}")
	})
	if err := http.ListenAndServe("127.0.0.1:${port}", nil); err != nil {
		panic(err)
	}
}
`;

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

test(
  "real Go: a broken build keeps the previous binary serving",
  { skip, timeout: 240000 },
  async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "vivativo-go-")));
    const port = await freePort();
    const url = `http://127.0.0.1:${port}/`;
    const version = async () => (await fetch(url)).text();
    const source = (text: string) => writeFile(join(root, "main.go"), text);
    await writeFile(join(root, "go.mod"), "module fixture\n\ngo 1.19\n");
    await source(program(port, "one"));
    const text = JSON.stringify({
      version: 1,
      workspace: { name: "go", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "go",
          go: { package: "." },
          timeoutMs: 180000,
          health: { type: "http", url },
        },
      },
    });
    const manifest = parseManifest(text);
    const plan = await review(root, manifest, "dev", text);
    const session = new Session(
      root,
      manifest,
      "dev",
      () => {},
      () => {},
      process.platform === "win32"
        ? {
            windowsRuntime: {
              helper: {
                extensionRoot,
                sha256: createHash("sha256")
                  .update(readFileSync(helper))
                  .digest("hex"),
              },
              executables: plan.windowsExecutables,
            },
          }
        : {},
    );
    try {
      await session.start();
      assert.equal(session.states.get("api")?.error, undefined);
      assert.equal(await version(), "one");
      await source("package main\nfunc main() { broken }\n");
      await session.restart("api");
      assert.equal(session.states.get("api")?.phase, "degraded");
      assert.equal(
        session.states.get("api")?.error,
        "build-failed-previous-version-running",
      );
      assert.equal(await version(), "one");
      await source(program(port, "two"));
      await session.restart("api");
      assert.equal(session.states.get("api")?.phase, "ready");
      assert.equal(await version(), "two");
    } finally {
      await session.stop();
      await rm(root, { recursive: true, force: true });
    }
    await assert.rejects(version());
  },
);
