import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseManifest } from "../packages/contracts/src/manifest";
import { manifestJsonSchema } from "../packages/contracts/src/manifest-json-schema";

const lf = (text: string) => text.replaceAll("\r\n", "\n");

test("the bundled editor schema matches the runtime schema", async () => {
  const bundled = JSON.parse(
    await readFile("packages/extension/schemas/vivativo.schema.json", "utf8"),
  );
  assert.deepEqual(
    bundled,
    JSON.parse(JSON.stringify(manifestJsonSchema())),
    "run pnpm build:schema",
  );
  assert.deepEqual(Object.keys(bundled.properties).sort(), [
    "profiles",
    "services",
    "version",
    "workspace",
  ]);
  assert.ok(bundled.required.includes("services"));
});

test("the shipped fixture and the documented examples are valid", async () => {
  parseManifest(await readFile("fixtures/http/vivativo.yaml", "utf8"));
  const readme = lf(await readFile("README.md", "utf8"));
  const example = /```yaml\n(version: 1[\s\S]*?)```/.exec(readme)?.[1];
  assert.ok(example, "the README has a manifest example");
  parseManifest(example);
});

test("invalid fixtures are rejected", () => {
  const base = (service: object, extra: object = {}) =>
    JSON.stringify({
      version: 1,
      workspace: { name: "x", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: { api: service },
      ...extra,
    });
  const valid = { adapter: "command", exec: { file: "node" } };
  parseManifest(base(valid));
  for (const [label, source] of [
    ["unknown version", base(valid, { version: 2 })],
    ["unknown field", base({ ...valid, shell: true })],
    ["unknown adapter", base({ ...valid, adapter: "shell" })],
    ["no command", base({ adapter: "command" })],
    [
      "remote probe",
      base({ ...valid, health: { type: "http", url: "http://example.com" } }),
    ],
    ["alias", "a: &x 1\nb: *x\n"],
    ["not an object", "[]"],
  ])
    assert.throws(() => parseManifest(source!), label);
});
