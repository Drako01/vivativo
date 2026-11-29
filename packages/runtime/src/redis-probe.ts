import { connect } from "node:net";
import type { DatabaseProbe } from "./database-readiness";

const maxReplyBytes = 4096;
const attemptMs = 1500;

/** RESP array of bulk strings; byte lengths make escaping unnecessary. */
export function encodeCommand(parts: readonly string[]): string {
  return (
    `*${parts.length}\r\n` +
    parts.map((part) => `$${Buffer.byteLength(part)}\r\n${part}\r\n`).join("")
  );
}

/** Judges the AUTH and PING replies. Server text is never propagated. */
export function redisVerdict(reply: string): "ready" | "retry" | undefined {
  const lines = reply.split("\r\n").slice(0, -1);
  for (const [index, line] of lines.slice(0, 2).entries()) {
    if (line === (index ? "+PONG" : "+OK")) continue;
    if (/^-(?:LOADING|BUSY|MASTERDOWN|TRYAGAIN) /.test(line)) return "retry";
    if (line.startsWith("-NOPERM "))
      throw new Error("database-permission-denied");
    if (/^-(?:WRONGPASS|NOAUTH) /.test(line) || /^-ERR .*AUTH/.test(line))
      throw new Error("database-authentication-failed");
    throw new Error("database-protocol-unexpected");
  }
  return lines.length >= 2 ? "ready" : undefined;
}

/** Authenticates and sends PING. Works for Redis and Valkey. */
export const probeRedis: DatabaseProbe = (binding, credential, signal) => {
  signal.throwIfAborted();
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(attemptMs)]);
  return new Promise((resolve, reject) => {
    const socket = connect({ host: binding.host, port: binding.port });
    let reply = "";
    let settled = false;
    const finish = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      bounded.removeEventListener("abort", abort);
      socket.destroy();
      outcome();
    };
    const retry = () => finish(() => resolve("retry"));
    const abort = () =>
      signal.aborted ? finish(() => reject(signal.reason)) : retry();
    socket.setEncoding("utf8");
    socket.once("connect", () => {
      const auth = credential.username
        ? ["AUTH", credential.username, credential.password]
        : ["AUTH", credential.password];
      socket.write(encodeCommand(auth) + encodeCommand(["PING"]));
    });
    socket.on("data", (chunk: string) => {
      reply += chunk;
      try {
        if (reply.length > maxReplyBytes)
          throw new Error("database-protocol-unexpected");
        const verdict = redisVerdict(reply);
        if (verdict) finish(() => resolve(verdict));
      } catch (error) {
        finish(() => reject(error));
      }
    });
    socket.once("error", retry);
    socket.once("close", retry);
    bounded.addEventListener("abort", abort, { once: true });
    if (bounded.aborted) abort();
  });
};
