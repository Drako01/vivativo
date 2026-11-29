import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  composeDatabases,
  databaseFromImage,
  databasesFromDependencies,
} from "../packages/scanner/src/database";
import { scan } from "../packages/scanner/src/scan";
import { parseManifest } from "../packages/contracts/src/manifest";
import { dependencyOrder } from "../packages/core/src/dag";
import { serverDatabaseSchema } from "../packages/contracts/src/database";

test("detect database images without guessing custom registries", () => {
  assert.equal(
    databaseFromImage("docker.io/library/postgres:17"),
    "postgresql",
  );
  assert.equal(
    databaseFromImage("mcr.microsoft.com/mssql/server:2022"),
    "sqlserver",
  );
  assert.equal(databaseFromImage("company/postgres:17"), undefined);
  assert.equal(databaseFromImage("${DB_IMAGE}"), undefined);
});

test("detect database dependencies without leaking connection values", () => {
  assert.deepEqual(
    databasesFromDependencies(["pg", "mongoose", "mysql2", "pg", "react"]),
    ["mongodb", "mysql", "postgresql"],
  );
  const result = composeDatabases(
    "services:\n  db:\n    image: postgres:17\n    environment:\n      PASSWORD: synthetic-secret\n",
    "compose.yaml",
  );
  assert.equal(result[0]?.databaseEngine, "postgresql");
  assert.equal(result[0]?.databaseService, "db");
  assert.doesNotMatch(JSON.stringify(result), /synthetic-secret/);
});

test("SQLite discovery checks the file signature", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-db-"));
  try {
    await writeFile(join(root, "real.db"), "SQLite format 3\0");
    await writeFile(join(root, "fake.db"), "not a SQLite database");
    const result = await scan(root);
    assert.deepEqual(
      result
        .filter((item) => item.kind === "database")
        .map((item) => item.path),
      ["real.db"],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("database attach requires a loopback TCP endpoint", () => {
  const source = {
    version: 1,
    workspace: { name: "db", defaultProfile: "dev" },
    profiles: { dev: { services: ["db"] } },
    services: {
      db: {
        adapter: "database",
        databaseEngine: "postgresql",
        mode: "attach",
        health: { type: "tcp", port: 5432 },
      },
    },
  };
  assert.equal(
    parseManifest(JSON.stringify(source)).services.db?.databaseEngine,
    "postgresql",
  );
  source.services.db.mode = "managed";
  assert.throws(() => parseManifest(JSON.stringify(source)));
});

test("every server engine can gate a healthy dependency", () => {
  for (const engine of serverDatabaseSchema.options) {
    const manifest = parseManifest(
      JSON.stringify({
        version: 1,
        workspace: { name: "db", defaultProfile: "dev" },
        profiles: { dev: { services: ["db", "api"] } },
        services: {
          db: {
            adapter: "database",
            databaseEngine: engine,
            mode: "attach",
            health: { type: "tcp", port: 5432 },
          },
          api: {
            adapter: "command",
            exec: { file: "node", args: ["server.js"] },
            dependsOn: [{ service: "db", condition: "healthy" }],
          },
        },
      }),
    );
    assert.deepEqual(dependencyOrder(manifest, "dev"), ["db", "api"]);
  }
});
