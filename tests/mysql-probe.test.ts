import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { mysqlFailure, probeMysql } from "../packages/runtime/src/mysql-probe";

const probe = (port: number, username = "app", signal?: AbortSignal) =>
  probeMysql(
    { engine: "mysql", host: "127.0.0.1", port },
    { username, password: "synthetic-secret" },
    signal ?? new AbortController().signal,
  );

async function serve(
  onConnection: (socket: Socket) => void,
  run: (port: number) => Promise<void>,
) {
  const sockets: Socket[] = [];
  const server = createServer((socket) => {
    sockets.push(socket);
    onConnection(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run((server.address() as AddressInfo).port);
  } finally {
    for (const socket of sockets) socket.destroy();
    server.close();
  }
}

test("only known server errors are fatal and messages are discarded", () => {
  assert.equal(mysqlFailure({ errno: 1053 }), "retry");
  assert.equal(mysqlFailure(undefined), "retry");
  for (const [error, message] of [
    [{ errno: 1045 }, "database-authentication-failed"],
    [{ errno: 1044 }, "database-permission-denied"],
    [{ errno: 1049 }, "database-not-found"],
    [
      { code: "MYSQL_CLEAR_PASSWORD_NOT_ENABLED" },
      "database-authentication-method-rejected",
    ],
  ] as const)
    assert.throws(() => mysqlFailure({ ...error, message: "secret" }), {
      message,
    });
});

test("the probe requires a user name", async () => {
  await assert.rejects(probe(1, ""), /database-username-required/);
});

test("closed and silent servers are retried and cancellation rejects", async () => {
  await serve(
    (socket) => socket.end(),
    async (port) => assert.equal(await probe(port), "retry"),
  );
  await serve(
    () => {},
    async (port) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 100);
      await assert.rejects(probe(port, "app", controller.signal), {
        name: "AbortError",
      });
    },
  );
});
