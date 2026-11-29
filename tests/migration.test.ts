import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseManifest,
  serviceSchema,
} from "../packages/contracts/src/manifest";
import { Session, type MigrationRequest } from "../packages/core/src/session";
import { databaseTargets } from "../packages/core/src/migration";

const manifest = parseManifest(
  JSON.stringify({
    version: 1,
    workspace: { name: "m", defaultProfile: "dev" },
    profiles: { dev: { services: ["db", "container", "migrate", "api"] } },
    services: {
      container: {
        adapter: "docker-compose",
        compose: { file: "compose.yaml", service: "pg" },
      },
      db: {
        adapter: "database",
        databaseEngine: "postgresql",
        mode: "attach",
        health: { type: "tcp", port: 55432 },
        dependsOn: [{ service: "container", condition: "started" }],
      },
      migrate: {
        kind: "job",
        migration: true,
        adapter: "command",
        exec: { file: "migrate-tool", args: ["up"] },
        dependsOn: [{ service: "db", condition: "healthy" }],
      },
      api: {
        adapter: "command",
        exec: { file: "node", args: ["api.js"] },
        dependsOn: [{ service: "migrate", condition: "completed" }],
      },
    },
  }),
);

test("database targets are collected through the dependency chain", () => {
  assert.deepEqual(databaseTargets(manifest, "migrate"), [
    "db (postgresql 127.0.0.1:55432)",
  ]);
  assert.deepEqual(databaseTargets(manifest, "db"), []);
});

test("only command jobs can be migrations", () => {
  for (const invalid of [
    { adapter: "command", exec: { file: "x" }, migration: true },
    { adapter: "command", kind: "device", mode: "attach", migration: true },
  ])
    assert.equal(serviceSchema.safeParse(invalid).success, false);
});

test("a migration never runs without its own approval", async () => {
  const only = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "m", defaultProfile: "dev" },
      profiles: { dev: { services: ["migrate", "api"] } },
      services: {
        migrate: {
          kind: "job",
          migration: true,
          adapter: "command",
          exec: { file: "migrate-tool", args: ["up"] },
        },
        api: {
          adapter: "command",
          exec: { file: "node" },
          dependsOn: [{ service: "migrate", condition: "completed" }],
        },
      },
    }),
  );
  const asked: MigrationRequest[] = [];
  for (const confirmMigration of [
    undefined,
    async (request: MigrationRequest) => {
      asked.push(request);
      return false;
    },
  ]) {
    const session = new Session(
      process.cwd(),
      only,
      "dev",
      () => {},
      () => {},
      { confirmMigration },
    );
    await session.start();
    assert.equal(
      session.states.get("migrate")?.error,
      "migration-not-approved",
    );
    assert.equal(session.states.get("api")?.error, "dependency-failed");
    await session.stop();
  }
  assert.deepEqual(asked, [
    {
      service: "migrate",
      command: ["migrate-tool", "up"],
      cwd: ".",
      databases: [],
    },
  ]);
});
