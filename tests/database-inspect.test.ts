import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sqliteSchema } from "../packages/runtime/src/sqlite-schema";
import { parseKeyspace } from "../packages/runtime/src/database-inspect";
import { credentialRecipients } from "../packages/runtime/src/database-readiness";
import { parseManifest } from "../packages/contracts/src/manifest";

test("the schema of a real SQLite file is read without touching it", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-sqlite-"));
  const path = join(root, "app.db");
  try {
    const database = new DatabaseSync(path);
    // Small pages and many tables force interior pages in the schema tree.
    database.exec("PRAGMA page_size=512");
    for (let i = 0; i < 120; i++)
      database.exec(
        `CREATE TABLE table_${String(i).padStart(3, "0")} (id INTEGER PRIMARY KEY, secret TEXT)`,
      );
    database.exec("CREATE VIEW visible AS SELECT id FROM table_000");
    database.exec("CREATE INDEX by_secret ON table_000 (secret)");
    // A statement long enough to spill into overflow pages.
    database.exec(
      `CREATE TABLE wide (${Array.from({ length: 200 }, (_, i) => `column_${i} TEXT`).join(", ")})`,
    );
    database.exec("INSERT INTO table_000 (secret) VALUES ('hunter2-row')");
    database.close();
    const before = await readFile(path);
    const { objects, truncated } = await sqliteSchema(path);
    assert.equal(truncated, false);
    const of = (type: string) =>
      objects.filter((item) => item.type === type).map((item) => item.name);
    assert.equal(of("table").length, 121);
    assert.ok(of("table").includes("wide"));
    assert.deepEqual(of("view"), ["visible"]);
    assert.deepEqual(of("index"), ["by_secret"]);
    assert.ok(!JSON.stringify(objects).includes("hunter2"));
    assert.deepEqual(await readFile(path), before);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("damaged and foreign files fail closed", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-sqlite-"));
  try {
    const cases: [string, Buffer][] = [
      ["text.db", Buffer.from("not a database".repeat(20))],
      ["empty.db", Buffer.alloc(0)],
      [
        "truncated.db",
        Buffer.concat([Buffer.from("SQLite format 3\0"), Buffer.alloc(84, 1)]),
      ],
    ];
    for (const [name, bytes] of cases) {
      await writeFile(join(root, name), bytes);
      await assert.rejects(
        sqliteSchema(join(root, name)),
        /sqlite-schema-unreadable/,
        name,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("key spaces are reported as counts only", () => {
  assert.deepEqual(
    parseKeyspace("# Keyspace\r\ndb0:keys=3,expires=0\r\ndb2:keys=10,x=1\r\n"),
    ["db0: 3 keys", "db2: 10 keys"],
  );
  assert.deepEqual(parseKeyspace("# Keyspace\r\n"), []);
});

test("several databases on custom ports keep separate endpoints", () => {
  const database = (databaseEngine: string, port: number) => ({
    adapter: "database",
    databaseEngine,
    mode: "attach",
    health: { type: "tcp", port },
  });
  const manifest = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "many", defaultProfile: "dev" },
      profiles: { dev: { services: ["orders", "catalog", "cache"] } },
      services: {
        orders: database("postgresql", 15432),
        catalog: database("postgresql", 25432),
        cache: database("redis", 16379),
      },
    }),
  );
  assert.deepEqual(
    credentialRecipients(
      manifest,
      ["orders", "catalog", "cache"],
      ["orders", "catalog", "cache"],
    ),
    [
      "orders (postgresql 127.0.0.1:15432)",
      "catalog (postgresql 127.0.0.1:25432)",
      "cache (redis 127.0.0.1:16379)",
    ],
  );
});
