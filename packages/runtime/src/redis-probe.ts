import { connect } from "node:net";
import type { DatabaseProbe } from "./database-readiness";
import { probeAttempt } from "./probe-attempt";

const maxReplyBytes = 4096;

/** RESP array of bulk strings; byte lengths make escaping unnecessary. */
export function encodeCommand(parts: readonly string[]): string {
  return (
    `*${parts.length}\r\n` +
    parts.map((part) => `$${Buffer.byteLength(part)}\r\n${part}\r\n`).join("")
  );
}

export function authCommand(credential: {
  username: string;
  password: string;
}): string[] {
  return credential.username
    ? ["AUTH", credential.username, credential.password]
    : ["AUTH", credential.password];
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
export const probeRedis: DatabaseProbe = async (binding, credential, signal) =>
  probeAttempt(signal, 1500, (settle) => {
    const socket = connect({ host: binding.host, port: binding.port });
    let reply = "";
    const retry = () => settle(() => "retry");
    socket.setEncoding("utf8");
    socket.once("connect", () => {
      socket.write(
        encodeCommand(authCommand(credential)) + encodeCommand(["PING"]),
      );
    });
    socket.on("data", (chunk: string) => {
      reply += chunk;
      let verdict: ReturnType<typeof redisVerdict>;
      try {
        if (reply.length > maxReplyBytes)
          throw new Error("database-protocol-unexpected");
        verdict = redisVerdict(reply);
      } catch (error) {
        settle(() => {
          throw error;
        });
        return;
      }
      if (verdict) settle(() => verdict);
    });
    socket.once("error", retry);
    socket.once("close", retry);
    return () => void socket.destroy();
  });
