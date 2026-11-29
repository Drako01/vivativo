import { test } from "node:test";
import assert from "node:assert/strict";
import { probePostgres } from "../../packages/runtime/src/postgres-probe";
import { databaseCheck } from "../../packages/runtime/src/database-readiness";
import { serviceSchema } from "../../packages/contracts/src/manifest";

// Point these only at a disposable server; CI starts one for this file.
const port = Number(process.env.VIVATIVO_TEST_POSTGRES_PORT);
const password = process.env.VIVATIVO_TEST_POSTGRES_PASSWORD ?? "";
const binding = { engine: "postgresql" as const, host: "127.0.0.1" as const };
const signal = () => AbortSignal.timeout(30000);

test(
  "real PostgreSQL: authenticated readiness and fixed failure codes",
  { skip: !port },
  async () => {
    const target = { ...binding, port };
    const credential = { username: "postgres", password };
    const spec = serviceSchema.parse({
      adapter: "database",
      databaseEngine: "postgresql",
      mode: "attach",
      timeoutMs: 30000,
      health: { type: "tcp", port },
    });
    const check = databaseCheck({ load: async () => credential });
    assert.deepEqual(await check("db", spec, signal()), { verified: true });
    await assert.rejects(
      probePostgres(
        target,
        { ...credential, password: "wrong-password" },
        signal(),
      ),
      { message: "database-authentication-failed" },
    );
    await assert.rejects(
      probePostgres(
        target,
        { ...credential, database: "missing_database" },
        signal(),
      ),
      { message: "database-not-found" },
    );
  },
);
