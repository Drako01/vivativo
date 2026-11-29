import { test } from "node:test";
import assert from "node:assert/strict";
import { parseManifest } from "../packages/contracts/src/manifest";

type Json = Record<string, unknown>;

function manifest(service: Json, extra: Json = {}): string {
  return JSON.stringify({
    version: 1,
    workspace: { name: "w", defaultProfile: "dev" },
    profiles: { dev: { services: ["api"] } },
    services: { api: service },
    ...extra,
  });
}

const command = { adapter: "command", exec: { file: "node" } };

test("manifest defaults are applied to a minimal service", () => {
  const api = parseManifest(manifest(command)).services.api!;
  assert.deepEqual(api.exec?.args, []);
  assert.deepEqual(api.dependsOn, []);
  assert.equal(api.mode, "managed");
  assert.equal(api.timeoutMs, 30000);
});

test("manifest rejects unknown fields, remote targets and bad names", () => {
  for (const source of [
    manifest({ ...command, shell: true }),
    manifest(command, { unexpected: 1 }),
    manifest({ ...command, url: "http://example.com" }),
    manifest({ ...command, url: "http://user:secret@127.0.0.1" }),
    manifest({ ...command, url: "not a url" }),
    manifest({ ...command, url: "file:///etc/passwd" }),
    manifest({
      ...command,
      health: { type: "tcp", host: "10.0.0.1", port: 80 },
    }),
    manifest({ ...command, timeoutMs: 1.5 }),
    manifest({
      ...command,
      exec: { file: "node", args: Array(129).fill("a") },
    }),
    manifest(command, { services: { "bad name": command } }),
    manifest(command, {
      services: { api: command, constructor_: command, "../x": command },
    }),
  ])
    assert.throws(() => parseManifest(source));
});
