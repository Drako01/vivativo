import { test } from "node:test";
import assert from "node:assert/strict";
import { parseManifest } from "../packages/contracts/src/manifest";
import { dependencyOrder } from "../packages/core/src/dag";
import { redact, LogBuffer } from "../packages/runtime/src/redact";
import { classify, Coalescer } from "../packages/core/src/reload";
import { parseAdbDevices } from "../packages/adapter-android/src/discovery";
const base = {
  version: 1,
  workspace: { name: "Fixture", defaultProfile: "dev" },
  profiles: { dev: { services: ["web", "api"] } },
  services: {
    api: {
      adapter: "command",
      exec: { file: "node", args: ["server.js"] },
      health: { type: "tcp", port: 8080 },
    },
    web: {
      adapter: "web-preview",
      mode: "attach",
      url: "http://127.0.0.1:3000",
      dependsOn: [{ service: "api", condition: "healthy" }],
    },
  },
};
test("DAG order", () =>
  assert.deepEqual(
    dependencyOrder(parseManifest(JSON.stringify(base)), "dev"),
    ["api", "web"],
  ));
test("reject cycles", () => {
  const value = structuredClone(base);
  Object.assign(value.services.api, {
    dependsOn: [{ service: "web", condition: "started" }],
  });
  assert.throws(
    () => dependencyOrder(parseManifest(JSON.stringify(value)), "dev"),
    /cycle/,
  );
});
test("reject remote probe", () => {
  const value = structuredClone(base);
  value.services.web.url = "https://example.com";
  assert.throws(() => parseManifest(JSON.stringify(value)));
});
test("reject duplicate YAML keys", () =>
  assert.throws(() => parseManifest("version: 1\nversion: 1")));
test("redact known credentials", () =>
  assert.doesNotMatch(
    redact("postgres://u:password@localhost token=abc"),
    /password@|abc/,
  ));
test("bounded logs", () => {
  const b = new LogBuffer(32);
  b.append("a".repeat(100));
  assert.equal(b.snapshot().length, 0);
});
test("exclude generated and review database files", () => {
  assert.equal(classify("build/Foo.kt", ["**/*"], []), "ignore");
  assert.equal(classify("db/migrate.sql", ["**/*"], []), "review");
  assert.equal(classify("src/main.go", ["**/*.go"], []), "source");
});
test("device inventory preserves authorization state", () =>
  assert.deepEqual(
    parseAdbDevices(
      "List of devices attached\nemulator-5554 device\nphone unauthorized\n",
    ),
    [
      { serial: "emulator-5554", state: "device", virtual: true },
      { serial: "phone", state: "unauthorized", virtual: false },
    ],
  ));
test("coalesce changes", async () => {
  const batches: string[][] = [];
  const queue = new Coalescer(
    async (paths) => {
      batches.push(paths);
    },
    () => assert.fail("unexpected error"),
    10,
  );
  queue.push("a");
  queue.push("a");
  queue.push("b");
  await new Promise((r) => setTimeout(r, 60));
  queue.dispose();
  assert.deepEqual(batches, [["a", "b"]]);
});
