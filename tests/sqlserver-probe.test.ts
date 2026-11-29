import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import {
  probeSqlServer,
  sqlServerFailure,
} from "../packages/runtime/src/sqlserver-probe";

const probe = (port: number, username = "sa", signal?: AbortSignal) =>
  probeSqlServer(
    { engine: "sqlserver", host: "127.0.0.1", port },
    { username, password: "synthetic-secret" },
    signal ?? new AbortController().signal,
  );

test("only known server error numbers are fatal", () => {
  assert.equal(sqlServerFailure([]), "retry");
  assert.equal(sqlServerFailure([18401]), "retry");
  assert.throws(() => sqlServerFailure([18456]), {
    message: "database-authentication-failed",
  });
  assert.throws(() => sqlServerFailure([18456, 4060]), {
    message: "database-not-found",
  });
  assert.throws(() => sqlServerFailure([229]), {
    message: "database-permission-denied",
  });
});

test("the probe requires a user name", async () => {
  await assert.rejects(probe(1, ""), /database-username-required/);
});

test("closed servers are retried and cancellation rejects", async () => {
  const sockets: Socket[] = [];
  let silent = false;
  const server = createServer((socket) => {
    sockets.push(socket);
    if (!silent) socket.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = server.address() as AddressInfo;
    assert.equal(await probe(port), "retry");
    silent = true;
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    await assert.rejects(probe(port, "sa", controller.signal), {
      name: "AbortError",
    });
  } finally {
    for (const socket of sockets) socket.destroy();
    server.close();
  }
});
