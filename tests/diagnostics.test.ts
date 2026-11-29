import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDiagnostics } from "../packages/core/src/diagnostics";
import { redact, redactValues } from "../packages/runtime/src/redact";
import { CredentialVault } from "../packages/runtime/src/credential-vault";

const leaky = [
  '{"password": "synthetic-one"}',
  "Server=db;User Id=sa;Pwd=synthetic-two;",
  "amqp://app:synthetic-three@127.0.0.1:5672",
  "redis://:synthetic-four@127.0.0.1:6379",
  "Authorization: Basic c3ludGhldGljLWZpdmU=",
  "using ghp_abcdefghijklmnopqrstuvwxyz0123456789",
  "using AKIAABCDEFGHIJKLMNOP",
  "-----BEGIN RSA PRIVATE KEY-----\nsynthetic-six\n-----END RSA PRIVATE KEY-----",
  "client_secret='synthetic-seven'",
].join("\n");

test("common credential shapes are redacted", () => {
  const clean = redact(leaky);
  assert.doesNotMatch(clean, /synthetic-|c3ludGhldGlj|ghp_abc|AKIAABCDEF/);
  assert.match(clean, /Server=db;User Id=sa/);
  assert.equal(
    redact("GET http://127.0.0.1:3000/health 200"),
    "GET http://127.0.0.1:3000/health 200",
  );
});

test("an unterminated private key is removed to the end", () => {
  assert.doesNotMatch(
    redact("-----BEGIN PRIVATE KEY-----\nsynthetic"),
    /synthetic/,
  );
});

test("known values are removed even without a recognizable label", () => {
  assert.equal(
    redactValues("opaque-value-long then opaque-value", [
      "opaque-value",
      "opaque-value-long",
      "abc",
    ]),
    "[REDACTED] then [REDACTED]",
  );
  assert.equal(redactValues("abc", ["abc"]), "abc");
});

test("a report keeps only allowlisted fields and no secret values", () => {
  const report = buildDiagnostics(
    {
      extensionVersion: "0.1.0",
      editorVersion: "1.99.0",
      platform: "win32",
      arch: "x64",
      remote: false,
      trusted: true,
      android: { sdkFound: true, jdkFound: false },
      profile: "dev",
      services: [
        {
          name: "api",
          adapter: "command",
          phase: "failed",
          ownership: "managed",
          error: "failed for stored-opaque",
          logs: [...leaky.split("\n"), 'echo "stored-opaque"'],
          environment: { TOKEN: "synthetic-env" },
        } as never,
      ],
      storedCredentials: ["db"],
    },
    ["stored-opaque"],
    new Date("2026-01-01T00:00:00Z"),
  );
  assert.doesNotMatch(report, /synthetic|stored-opaque|environment/);
  const parsed = JSON.parse(report);
  assert.equal(parsed.generatedAt, "2026-01-01T00:00:00.000Z");
  assert.deepEqual(parsed.storedCredentials, ["db"]);
});

test("the vault exposes stored passwords only for scrubbing", async () => {
  const secrets = new Map<string, string>();
  const state = new Map<string, unknown>();
  const vault = new CredentialVault(
    {
      get: async (key) => secrets.get(key),
      store: async (key, value) => void secrets.set(key, value),
      delete: async (key) => void secrets.delete(key),
    },
    {
      get: (key) => state.get(key),
      update: async (key, value) => void state.set(key, value),
    },
    "/work",
  );
  await vault.save(
    "db",
    { engine: "redis", host: "127.0.0.1", port: 6379 },
    { username: "", password: "stored-opaque" },
  );
  assert.deepEqual(await vault.passwords(), ["stored-opaque"]);
});
