import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composeInputs } from "../packages/runtime/src/compose-inputs";
import {
  composeImages,
  composeStatus,
  startCompose,
  type DockerRunner,
} from "../packages/runtime/src/compose";
import { parseManifest } from "../packages/contracts/src/manifest";
import { review } from "../packages/core/src/approval";

async function workspace(
  files: Record<string, string>,
  run: (root: string) => Promise<void>,
) {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "vivativo-inputs-")),
  );
  try {
    for (const [name, text] of Object.entries(files)) {
      await mkdir(join(root, name, ".."), { recursive: true });
      await writeFile(join(root, name), text);
    }
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const files = {
  "compose.yaml": `
include:
  - infra/db.yaml
  - path: [infra/cache.yaml]
    env_file: infra/cache.env
x-base: &base { restart: "no" }
services:
  api:
    <<: *base
    extends: { file: shared/base.yaml, service: app }
    env_file:
      - api.env
      - { path: optional.env, required: false }
`,
  "infra/db.yaml": "include: [../shared/extra.yaml]\n",
  "infra/cache.yaml": "services: {}\n",
  "infra/cache.env": "A=1\n",
  "shared/base.yaml": "services: { app: { image: x } }\n",
  "shared/extra.yaml": "services: {}\n",
  "api.env": "B=1\n",
};

test("included, extended and env files are all found", () =>
  workspace(files, async (root) => {
    const inputs = await composeInputs(root, "compose.yaml");
    const names = inputs.map((i) => i.path.replaceAll("\\", "/"));
    for (const name of [
      "infra/db.yaml",
      "infra/cache.yaml",
      "infra/cache.env",
      "shared/base.yaml",
      "shared/extra.yaml",
      "api.env",
      "optional.env",
      ".env",
      "infra/.env",
    ])
      assert.ok(names.includes(name), name);
    assert.equal(
      inputs.find((i) => i.path === "optional.env")?.required,
      false,
    );
  }));

test("approval changes when an included file changes", () =>
  workspace(files, async (root) => {
    const source = JSON.stringify({
      version: 1,
      workspace: { name: "c", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "docker-compose",
          compose: { file: "compose.yaml", service: "api" },
        },
      },
    });
    const digest = async () =>
      (await review(root, parseManifest(source), "dev", source)).digest;
    const before = await digest();
    await writeFile(
      join(root, "shared", "extra.yaml"),
      "services: { sneaky: { image: y, privileged: true } }\n",
    );
    assert.notEqual(await digest(), before);
  }));

test("references that cannot be reviewed are refused", async () => {
  for (const [text, code] of [
    ["include: [oci://registry.test/app]", /unsupported/],
    ["include: ['https://example.test/c.yaml']", /unsupported/],
    ["include: ['${DIR}/c.yaml']", /unsupported/],
    ["include: ['../outside.yaml']", /outside-workspace/],
    ["services: { a: { env_file: '../secret' } }", /outside-workspace/],
  ] as const)
    await workspace({ "compose.yaml": text }, async (root) => {
      await assert.rejects(composeInputs(root, "compose.yaml"), code, text);
    });
});

test("failures report container state and missing images", async () => {
  const logged: string[] = [];
  const run: DockerRunner = async (args) => {
    if (args[0] === "context") return { stdout: "unix:///s\n", stderr: "" };
    if (args.includes("up"))
      throw Object.assign(new Error("docker-command-failed"), {
        stderr: "Error response from daemon: No such image: x/y:1",
      });
    return {
      stdout: args.includes("--format")
        ? '{"Service":"db","State":"exited","Health":"","ExitCode":3}\n'
        : "",
      stderr: "",
    };
  };
  const target = {
    cwd: "/w",
    file: "/w/c.yaml",
    service: "db",
    timeoutMs: 1000,
  };
  await assert.rejects(
    startCompose(
      target,
      new AbortController().signal,
      (line) => logged.push(line),
      run,
    ),
    /compose-image-missing/,
  );
  assert.match(logged.join(), /db: state exited, exit code 3/);
  assert.equal(composeStatus("not json"), undefined);
});

test("images are listed before an approved download", async () => {
  const calls: string[] = [];
  const run: DockerRunner = async (args) => {
    calls.push(args.join(" "));
    return {
      stdout: args[0] === "context" ? "npipe:////./pipe/docker" : "a:1\n",
      stderr: "",
    };
  };
  const plan = await composeImages(
    { cwd: "/w", file: "/w/c.yaml", service: "db" },
    new AbortController().signal,
    run,
  );
  assert.deepEqual(plan.images, ["a:1"]);
  assert.ok(!calls.some((call) => call.includes(" pull ")));
  await plan.pull();
  assert.match(calls.at(-1)!, /pull --quiet db$/);
});
