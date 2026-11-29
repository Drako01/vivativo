import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import {
  credentialRecipients,
  databaseCheck,
  type DatabaseProbe,
} from "../packages/runtime/src/database-readiness";
import {
  postgresFailure,
  probePostgres,
} from "../packages/runtime/src/postgres-probe";
import {
  parseManifest,
  serviceSchema,
} from "../packages/contracts/src/manifest";
import { Session } from "../packages/core/src/session";

const credential = { username: "app", password: "synthetic-secret" };
const source = { load: async () => credential };
const signal = () => new AbortController().signal;
const database = (engine = "postgresql", timeoutMs = 2000, port = 5432) =>
  serviceSchema.parse({
    adapter: "database",
    databaseEngine: engine,
    mode: "attach",
    timeoutMs,
    health: { type: "tcp", port },
  });

test("unsupported engines and missing credentials stay unverified", async () => {
  const never: DatabaseProbe = async () => assert.fail("must not connect");
  const check = databaseCheck(source, { postgresql: never });
  assert.deepEqual(await check("db", database("sqlserver"), signal()), {
    verified: false,
    reason: "database-engine-not-supported",
  });
  const empty = databaseCheck(
    { load: async () => undefined },
    { postgresql: never },
  );
  assert.deepEqual(await empty("db", database(), signal()), {
    verified: false,
    reason: "database-credential-missing",
  });
});

test("a starting server is retried until an authenticated query works", async () => {
  let attempts = 0;
  const check = databaseCheck(source, {
    postgresql: async () => (++attempts < 3 ? "retry" : "ready"),
  });
  assert.deepEqual(await check("db", database(), signal()), { verified: true });
  assert.equal(attempts, 3);
});

test("fatal failures, timeouts and cancellation end the wait", async () => {
  let attempts = 0;
  const denied = databaseCheck(source, {
    postgresql: async () => {
      attempts++;
      return postgresFailure({ code: "28P01", message: "synthetic-secret" });
    },
  });
  await assert.rejects(denied("db", database(), signal()), {
    message: "database-authentication-failed",
  });
  assert.equal(attempts, 1);
  const stuck = databaseCheck(source, { postgresql: async () => "retry" });
  await assert.rejects(
    stuck("db", database("postgresql", 250), signal()),
    /database-readiness-timeout/,
  );
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 50);
  await assert.rejects(stuck("db", database(), controller.signal), {
    name: "AbortError",
  });
});

test("only known SQLSTATE codes are fatal and messages are discarded", () => {
  assert.equal(postgresFailure({ code: "57P03" }), "retry");
  assert.equal(postgresFailure(new Error("synthetic-secret")), "retry");
  assert.equal(postgresFailure({ code: "__proto__" }), "retry");
  assert.throws(() => postgresFailure({ code: "3D000" }), {
    message: "database-not-found",
  });
});

test("the probe requires a user name and cancels a silent server", async () => {
  await assert.rejects(
    probePostgres(
      { engine: "postgresql", host: "127.0.0.1", port: 1 },
      { username: "", password: "synthetic-secret" },
      signal(),
    ),
    /database-username-required/,
  );
  const sockets: Socket[] = [];
  const server = createServer((socket) => sockets.push(socket));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    await assert.rejects(
      probePostgres(
        { engine: "postgresql", host: "127.0.0.1", port },
        credential,
        controller.signal,
      ),
      { name: "AbortError" },
    );
  } finally {
    for (const socket of sockets) socket.destroy();
    server.close();
  }
});

test("only a verified database unblocks healthy dependents", async () => {
  const server = createServer((socket) => socket.destroy());
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const manifest = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "db", defaultProfile: "dev" },
      profiles: { dev: { services: ["db", "api"] } },
      services: {
        db: database("postgresql", 2000, port),
        api: {
          kind: "job",
          adapter: "command",
          exec: { file: process.execPath, args: ["-e", ""] },
          dependsOn: [{ service: "db", condition: "healthy" }],
        },
      },
    }),
  );
  try {
    for (const verified of [false, true]) {
      const session = new Session(
        process.cwd(),
        manifest,
        "dev",
        () => {},
        () => {},
        undefined,
        undefined,
        async () =>
          verified
            ? { verified }
            : { verified, reason: "database-credential-missing" },
      );
      await session.start();
      assert.equal(
        session.states.get("db")?.phase,
        verified ? "ready" : "degraded",
      );
      assert.equal(
        session.states.get("api")?.error === "dependency-failed",
        !verified,
      );
      await session.stop();
    }
  } finally {
    server.close();
  }
});

test("approval lists only endpoints that will receive a credential", () => {
  const manifest = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "db", defaultProfile: "dev" },
      profiles: { dev: { services: ["db", "cache", "other"] } },
      services: {
        db: database(),
        cache: database("sqlserver"),
        other: database("postgresql", 2000, 6000),
      },
    }),
  );
  assert.deepEqual(
    credentialRecipients(manifest, ["db", "cache", "other"], ["db", "cache"]),
    ["db (postgresql 127.0.0.1:5432)"],
  );
});
