import { test } from "node:test";
import assert from "node:assert/strict";
import {
  databaseCheck,
  type DatabaseProbe,
} from "../../packages/runtime/src/database-readiness";
import {
  supportsAuthenticatedReadiness,
  type AuthenticatedEngine,
} from "../../packages/contracts/src/database";
import { credentialBinding } from "../../packages/contracts/src/credential";
import { serviceSchema } from "../../packages/contracts/src/manifest";
import { probePostgres } from "../../packages/runtime/src/postgres-probe";
import { probeRedis } from "../../packages/runtime/src/redis-probe";
import { probeMysql } from "../../packages/runtime/src/mysql-probe";
import { probeMongodb } from "../../packages/runtime/src/mongodb-probe";
import { probeSqlServer } from "../../packages/runtime/src/sqlserver-probe";
import { inspectDatabase } from "../../packages/runtime/src/database-inspect";
import { postgresClient } from "../../packages/runtime/src/postgres-probe";
import { mysqlConnection } from "../../packages/runtime/src/mysql-probe";
import { mongoClient } from "../../packages/runtime/src/mongodb-probe";
import {
  authCommand,
  encodeCommand,
} from "../../packages/runtime/src/redis-probe";
import { connect } from "node:net";
import { once } from "node:events";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../packages/contracts/src/credential";

// Point these only at a disposable server; scripts/test-databases.mjs does.
const engine = process.env.VIVATIVO_TEST_DB_ENGINE;
const port = Number(process.env.VIVATIVO_TEST_DB_PORT);
const password = process.env.VIVATIVO_TEST_DB_PASSWORD ?? "";
// A first-time MySQL server needs well over thirty seconds to initialize.
const timeoutMs = 150000;
const signal = () => AbortSignal.timeout(timeoutMs);
const clients: Record<AuthenticatedEngine, [DatabaseProbe, string]> = {
  postgresql: [probePostgres, "postgres"],
  mysql: [probeMysql, "root"],
  mariadb: [probeMysql, "root"],
  mongodb: [probeMongodb, "root"],
  sqlserver: [probeSqlServer, "sa"],
  redis: [probeRedis, ""],
  valkey: [probeRedis, ""],
};

test(
  `real ${engine}: authenticated readiness and rejected password`,
  { skip: !supportsAuthenticatedReadiness(engine) },
  async () => {
    assert.ok(supportsAuthenticatedReadiness(engine));
    const [probe, username] = clients[engine];
    const spec = serviceSchema.parse({
      adapter: "database",
      databaseEngine: engine,
      mode: "attach",
      timeoutMs,
      health: { type: "tcp", port },
    });
    const credential = { username, password };
    const check = databaseCheck({ load: async () => credential });
    assert.deepEqual(await check("db", spec, signal()), { verified: true });
    const binding = credentialBinding(spec)!;
    await assert.rejects(
      probe(binding, { username, password: "wrong-password" }, signal()),
      { message: "database-authentication-failed" },
    );
    // MongoDB creates databases lazily, so only SQL engines report it.
    if (username && engine !== "mongodb")
      await assert.rejects(
        probe(binding, { ...credential, database: "missing" }, signal()),
        { message: "database-not-found" },
      );
  },
);

/** Creates one object holding a marker value that must never be returned. */
async function seed(
  binding: CredentialBinding,
  credential: DatabaseCredential,
): Promise<string | undefined> {
  if (engine === "postgresql") {
    const client = postgresClient(binding, credential, "vivativo-test");
    await client.connect();
    await client.query("CREATE TABLE inspected (value text)");
    await client.query("INSERT INTO inspected VALUES ('row-marker')");
    await client.end();
    return "public.inspected";
  }
  if (engine === "mysql" || engine === "mariadb") {
    const connection = mysqlConnection(binding, credential).promise();
    await connection.query("CREATE DATABASE inspect_db");
    await connection.query("CREATE TABLE inspect_db.inspected (value text)");
    await connection.query(
      "INSERT INTO inspect_db.inspected VALUES ('row-marker')",
    );
    await connection.end();
    return "inspect_db.inspected";
  }
  if (engine === "mongodb") {
    const client = mongoClient(binding, credential);
    await client
      .db("inspect_db")
      .collection("inspected")
      .insertOne({ value: "row-marker" });
    await client.close();
    return "inspect_db.inspected";
  }
  if (engine === "redis" || engine === "valkey") {
    const socket = connect({ host: binding.host, port: binding.port });
    await once(socket, "connect");
    socket.write(
      encodeCommand(authCommand(credential)) +
        encodeCommand(["SET", "secret-key-name", "row-marker"]),
    );
    let reply = "";
    while (reply.split("+OK").length < 3)
      reply += String((await once(socket, "data"))[0]);
    socket.destroy();
    return "db0: 1 keys";
  }
}

test(
  `real ${engine}: inspection returns names and never records`,
  { skip: !supportsAuthenticatedReadiness(engine) },
  async () => {
    assert.ok(supportsAuthenticatedReadiness(engine));
    const [, username] = clients[engine];
    const spec = serviceSchema.parse({
      adapter: "database",
      databaseEngine: engine,
      mode: "attach",
      health: { type: "tcp", port },
    });
    const binding = credentialBinding(spec)!;
    const credential = { username, password };
    const expected = await seed(binding, credential);
    const result = await inspectDatabase(engine, binding, credential, signal());
    if (expected)
      assert.ok(result.names.includes(expected), result.names.join());
    assert.ok(!JSON.stringify(result).includes("row-marker"));
    assert.ok(!JSON.stringify(result).includes("secret-key-name"));
    await assert.rejects(
      inspectDatabase(
        engine,
        binding,
        { username, password: "wrong-password" },
        signal(),
      ),
      /database-(authentication-failed|inspection-failed)/,
    );
  },
);
