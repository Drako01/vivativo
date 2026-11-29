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

// Point these only at a disposable server; scripts/test-databases.mjs does.
const engine = process.env.VIVATIVO_TEST_DB_ENGINE;
const port = Number(process.env.VIVATIVO_TEST_DB_PORT);
const password = process.env.VIVATIVO_TEST_DB_PASSWORD ?? "";
const signal = () => AbortSignal.timeout(30000);
const clients: Record<AuthenticatedEngine, [DatabaseProbe, string]> = {
  postgresql: [probePostgres, "postgres"],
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
      timeoutMs: 30000,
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
    if (engine === "postgresql")
      await assert.rejects(
        probe(binding, { ...credential, database: "missing" }, signal()),
        { message: "database-not-found" },
      );
  },
);
