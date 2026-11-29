import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";
import {
  encodeCommand,
  probeRedis,
  redisVerdict,
} from "../packages/runtime/src/redis-probe";

async function serve(
  onData: (socket: Socket, data: string) => void,
  run: (port: number) => Promise<void>,
) {
  const sockets: Socket[] = [];
  const server = createServer((socket) => {
    sockets.push(socket);
    socket.on("data", (data) => onData(socket, String(data)));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await run((server.address() as AddressInfo).port);
  } finally {
    for (const socket of sockets) socket.destroy();
    server.close();
  }
}

const probe = (port: number, username = "", signal?: AbortSignal) =>
  probeRedis(
    { engine: "redis", host: "127.0.0.1", port },
    { username, password: "synthetic secret" },
    signal ?? new AbortController().signal,
  );

test("commands are length-prefixed so values cannot inject commands", () => {
  assert.equal(
    encodeCommand(["AUTH", "ñ\r\nFLUSHALL"]),
    "*2\r\n$4\r\nAUTH\r\n$12\r\nñ\r\nFLUSHALL\r\n",
  );
});

test("replies map to fixed outcomes without server text", () => {
  assert.equal(redisVerdict("+OK\r\n"), undefined);
  assert.equal(redisVerdict("+OK\r\n+PONG"), undefined);
  assert.equal(redisVerdict("+OK\r\n+PONG\r\n"), "ready");
  assert.equal(redisVerdict("-LOADING synthetic\r\n"), "retry");
  for (const [reply, message] of [
    ["-WRONGPASS synthetic secret\r\n", "database-authentication-failed"],
    [
      "-ERR AUTH <password> called without any password\r\n",
      "database-authentication-failed",
    ],
    ["+OK\r\n-NOPERM synthetic\r\n", "database-permission-denied"],
    ["HTTP/1.1 200 OK\r\n", "database-protocol-unexpected"],
  ] as const)
    assert.throws(() => redisVerdict(reply), { message });
});

test("the probe sends only AUTH and PING and accepts split replies", async () => {
  for (const username of ["", "app"]) {
    let received = "";
    await serve(
      (socket, data) => {
        received += data;
        if (!received.endsWith("PING\r\n")) return;
        socket.write("+OK\r\n+PO");
        setTimeout(() => socket.write("NG\r\n"), 20);
      },
      async (port) => assert.equal(await probe(port, username), "ready"),
    );
    const auth = ["AUTH", ...(username ? [username] : []), "synthetic secret"];
    assert.equal(received, encodeCommand(auth) + encodeCommand(["PING"]));
  }
});

test("closed, oversized and cancelled connections end the attempt", async () => {
  await serve(
    (socket) => socket.end(),
    async (port) => assert.equal(await probe(port), "retry"),
  );
  await serve(
    (socket) => socket.write("+".repeat(5000)),
    async (port) => {
      await assert.rejects(probe(port), /database-protocol-unexpected/);
    },
  );
  await serve(
    () => {},
    async (port) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 50);
      await assert.rejects(probe(port, "", controller.signal), {
        name: "AbortError",
      });
    },
  );
});
