import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import {
  mongoFailure,
  probeMongodb,
} from "../packages/runtime/src/mongodb-probe";

const probe = (port: number, username = "app", signal?: AbortSignal) =>
  probeMongodb(
    { engine: "mongodb", host: "127.0.0.1", port },
    { username, password: "synthetic-secret" },
    signal ?? new AbortController().signal,
  );

test("only authentication and permission codes are fatal", () => {
  assert.equal(mongoFailure({ code: 91 }), "retry");
  assert.equal(mongoFailure(undefined), "retry");
  assert.throws(() => mongoFailure({ code: 18, message: "synthetic-secret" }), {
    message: "database-authentication-failed",
  });
  assert.throws(() => mongoFailure({ code: 13 }), {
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
    await assert.rejects(probe(port, "app", controller.signal), {
      name: "AbortError",
    });
  } finally {
    for (const socket of sockets) socket.destroy();
    server.close();
  }
});
