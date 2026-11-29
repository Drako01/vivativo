import { test } from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { review } from "../packages/core/src/approval";
import assert from "node:assert/strict";
import {
  assertLocalEngine,
  startCompose,
  type DockerRunner,
} from "../packages/runtime/src/compose";
import { parseManifest } from "../packages/contracts/src/manifest";

const target = {
  cwd: "/work",
  file: "/work/compose.yaml",
  service: "db",
  timeoutMs: 5000,
};
const signal = () => new AbortController().signal;

/** Simulates the CLI: `up` makes the given services run. */
function engine(initial: string[], brings: string[], upFails = false) {
  const running = new Set(initial);
  const calls: string[][] = [];
  const run: DockerRunner = async (args) => {
    calls.push(args);
    if (args[0] === "context") return { stdout: "unix:///sock\n", stderr: "" };
    const verb = args[3];
    if (verb === "up") {
      for (const name of brings) running.add(name);
      if (upFails)
        throw Object.assign(new Error("docker-command-failed"), {
          stderr: "password: synthetic-secret",
        });
    }
    if (verb === "stop") for (const name of args.slice(4)) running.delete(name);
    return {
      stdout: verb === "ps" ? [...running].join("\n") : "",
      stderr: "",
    };
  };
  return { run, calls, running };
}

test("only services started by this call are stopped", async () => {
  const fake = engine(["external"], ["db", "cache"]);
  const resource = await startCompose(target, signal(), () => {}, fake.run);
  assert.equal(resource.owned, true);
  await resource.stop();
  await resource.stop();
  assert.deepEqual([...fake.running], ["external"]);
  assert.equal(fake.calls.filter((args) => args[3] === "stop").length, 1);
});

test("an already running service stays external and untouched", async () => {
  const fake = engine(["db"], []);
  const resource = await startCompose(target, signal(), () => {}, fake.run);
  assert.equal(resource.owned, false);
  await resource.stop();
  assert.deepEqual([...fake.running], ["db"]);
});

test("commands never build, pull, recreate, remove or rename", async () => {
  const fake = engine([], ["db"]);
  await (await startCompose(target, signal(), () => {}, fake.run)).stop();
  const up = fake.calls.find((args) => args[3] === "up")!;
  for (const flag of ["--no-build", "--no-recreate", "--wait"])
    assert.ok(up.includes(flag));
  assert.equal(up[up.indexOf("--pull") + 1], "never");
  for (const args of fake.calls)
    for (const forbidden of [
      "down",
      "rm",
      "kill",
      "-v",
      "--volumes",
      "-p",
      "--project-name",
    ])
      assert.ok(!args.includes(forbidden), forbidden);
});

test("a failed up stops what it started and redacts diagnostics", async () => {
  const fake = engine(["external"], ["db"], true);
  const lines: string[] = [];
  await assert.rejects(
    startCompose(target, signal(), (line) => lines.push(line), fake.run),
    { message: "compose-up-failed" },
  );
  assert.deepEqual([...fake.running], ["external"]);
  assert.doesNotMatch(lines.join(), /synthetic-secret/);
});

test("remote engines and option-like service names are refused", async () => {
  const remote: DockerRunner = async () => ({
    stdout: "ssh://host\n",
    stderr: "",
  });
  await assert.rejects(
    assertLocalEngine("/work", signal(), remote, {}),
    /compose-remote-engine-denied/,
  );
  await assert.rejects(
    assertLocalEngine("/work", signal(), remote, {
      DOCKER_HOST: "tcp://10.0.0.1:2375",
    }),
    /compose-remote-engine-denied/,
  );
  await assert.rejects(
    startCompose(
      { ...target, service: "--volumes" },
      signal(),
      () => {},
      remote,
    ),
    /compose-service-invalid/,
  );
});

test("the manifest requires an explicit compose file and service", () => {
  const source = (service: object) =>
    JSON.stringify({
      version: 1,
      workspace: { name: "c", defaultProfile: "dev" },
      profiles: { dev: { services: ["db"] } },
      services: { db: service },
    });
  const compose = { file: "compose.yaml", service: "db" };
  assert.equal(
    parseManifest(source({ adapter: "docker-compose", compose })).services.db
      ?.compose?.service,
    "db",
  );
  for (const invalid of [
    { adapter: "docker-compose" },
    { adapter: "docker-compose", compose, exec: { file: "docker" } },
    { adapter: "docker-compose", compose, mode: "attach" },
    { adapter: "docker-compose", compose: { ...compose, service: "-v" } },
    { adapter: "command", exec: { file: "node" }, compose },
  ])
    assert.throws(() => parseManifest(source(invalid)));
});

test("approval is bound to the compose file and adjacent env file", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-approval-"));
  try {
    await writeFile(join(root, "compose.yaml"), "services: {}");
    const source = JSON.stringify({
      version: 1,
      workspace: { name: "c", defaultProfile: "dev" },
      profiles: { dev: { services: ["db"] } },
      services: {
        db: {
          adapter: "docker-compose",
          compose: { file: "compose.yaml", service: "db" },
        },
      },
    });
    const digest = async () =>
      (await review(root, parseManifest(source), "dev", source)).digest;
    const first = await digest();
    assert.equal(await digest(), first);
    await writeFile(join(root, ".env"), "IMAGE=other");
    const withEnv = await digest();
    assert.notEqual(withEnv, first);
    await writeFile(join(root, "compose.yaml"), "services: { db: {} }");
    assert.notEqual(await digest(), withEnv);
    await rm(join(root, "compose.yaml"));
    await assert.rejects(digest(), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
