import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { Session } from "../../packages/core/src/session";

// Uses a real engine; scripts/test-databases.mjs enables it.
const image = process.env.VIVATIVO_TEST_COMPOSE_IMAGE;

test(
  "real Compose: owned services stop, external ones and data survive",
  { skip: !image },
  async () => {
    const project = "vivativo-test-" + randomBytes(6).toString("hex");
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "vivativo-compose-")),
    );
    const compose = (...args: string[]) =>
      execFileSync("docker", ["compose", ...args], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 120000,
      });
    const running = () =>
      compose("ps", "--services", "--status", "running")
        .split(/\r?\n/)
        .filter(Boolean)
        .sort();
    await writeFile(
      join(root, "compose.yaml"),
      [
        `name: ${project}`,
        "services:",
        "  outside:",
        `    image: ${image}`,
        "  db:",
        `    image: ${image}`,
        "    volumes: [data:/data]",
        "volumes:",
        "  data: {}",
        "",
      ].join("\n"),
    );
    const manifest = parseManifest(
      JSON.stringify({
        version: 1,
        workspace: { name: "c", defaultProfile: "dev" },
        profiles: { dev: { services: ["db"] } },
        services: {
          db: {
            adapter: "docker-compose",
            timeoutMs: 60000,
            compose: { file: "compose.yaml", service: "db" },
          },
        },
      }),
    );
    const start = async () => {
      const session = new Session(
        root,
        manifest,
        "dev",
        () => {},
        () => {},
      );
      await session.start();
      assert.equal(session.states.get("db")?.error, undefined);
      assert.equal(session.states.get("db")?.phase, "ready");
      return session;
    };
    try {
      compose("up", "--detach", "outside");
      const first = await start();
      assert.equal(first.states.get("db")?.ownership, "managed");
      compose("exec", "-T", "db", "sh", "-c", "echo kept > /data/marker");
      await first.stop();
      assert.deepEqual(running(), ["outside"]);
      const second = await start();
      assert.equal(
        compose("exec", "-T", "db", "cat", "/data/marker").trim(),
        "kept",
      );
      await second.stop();
      compose("start", "db");
      const adopted = await start();
      assert.equal(adopted.states.get("db")?.ownership, "external");
      await adopted.stop();
      assert.deepEqual(running(), ["db", "outside"]);
    } finally {
      // Removes only the uniquely named project created by this test.
      compose("down", "--volumes", "--timeout", "5");
      await rm(root, { recursive: true, force: true });
    }
  },
);
