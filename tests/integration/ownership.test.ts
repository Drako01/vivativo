import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { Session } from "../../packages/core/src/session";
import { occupied, endpoints } from "../../packages/runtime/src/ports";

test("expand localhost probe into both loopback families", () => {
  assert.deepEqual(
    endpoints({ type: "http", url: "http://localhost:8080", status: 200 }),
    [
      { host: "127.0.0.1", port: 8080 },
      { host: "::1", port: 8080 },
    ],
  );
});

test("unhealthy external HTTP listener is never claimed or stopped", async () => {
  const external = createServer((_, res) => {
    res.statusCode = 503;
    res.end("external");
  });
  await new Promise<void>((resolve) =>
    external.listen(0, "127.0.0.1", resolve),
  );
  try {
    const address = external.address();
    assert.ok(address && typeof address !== "string");
    const manifest = parseManifest(
      JSON.stringify({
        version: 1,
        workspace: { name: "ownership", defaultProfile: "dev" },
        profiles: { dev: { services: ["api"] } },
        services: {
          api: {
            adapter: "command",
            exec: { file: process.execPath, args: ["-e", "process.exit(99)"] },
            health: {
              type: "http",
              url: "http://127.0.0.1:" + address.port,
            },
          },
        },
      }),
    );
    const session = new Session(
      process.cwd(),
      manifest,
      "dev",
      () => {},
      () => {},
    );
    await session.start();
    assert.equal(session.states.get("api")?.phase, "failed");
    assert.match(session.states.get("api")?.error ?? "", /port-conflict/);
    assert.equal(session.states.get("api")?.ownership, "external");
    await session.stop();
    assert.equal(external.listening, true);
    assert.equal(
      await occupied(
        { host: "127.0.0.1", port: address.port },
        new AbortController().signal,
      ),
      true,
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      external.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("stop is idempotent while a readiness operation is active", async () => {
  const manifest = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "cancel", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "command",
          mode: "attach",
          health: { type: "tcp", port: 9 },
          timeoutMs: 10000,
        },
      },
    }),
  );
  const session = new Session(
    process.cwd(),
    manifest,
    "dev",
    () => {},
    () => {},
  );
  const startup = session.start();
  const first = session.stop();
  assert.equal(session.stop(), first);
  await Promise.all([startup, first]);
  assert.equal(session.states.get("api")?.phase, "stopped");
});
