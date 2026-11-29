import { Client } from "pg";
import type { DatabaseProbe } from "./database-readiness";

/** SQLSTATE codes where waiting cannot help. Server messages are discarded. */
const fatal: Readonly<Record<string, string>> = {
  "28P01": "database-authentication-failed",
  "28000": "database-authentication-failed",
  "3D000": "database-not-found",
  "42501": "database-permission-denied",
};

export function postgresFailure(error: unknown): "retry" {
  const code =
    error && typeof error === "object" && "code" in error
      ? String(error.code)
      : "";
  if (Object.hasOwn(fatal, code)) throw new Error(fatal[code]);
  return "retry";
}

/** Authenticates and runs one constant read-only statement. */
export const probePostgres: DatabaseProbe = async (
  binding,
  credential,
  signal,
) => {
  // pg falls back to PG* environment variables for omitted or empty settings.
  if (!credential.username) throw new Error("database-username-required");
  signal.throwIfAborted();
  const client = new Client({
    host: binding.host,
    port: binding.port,
    user: credential.username,
    password: credential.password,
    database: credential.database || credential.username,
    ssl: false,
    application_name: "vivativo-readiness",
    connectionTimeoutMillis: 1500,
    query_timeout: 1500,
  });
  // Socket failures also reject the pending call; this keeps them handled.
  client.on("error", () => undefined);
  let closing: Promise<void> | undefined;
  const close = () => (closing ??= client.end().catch(() => undefined));
  const abort = () => void close();
  signal.addEventListener("abort", abort, { once: true });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return "ready";
  } catch (error) {
    signal.throwIfAborted();
    return postgresFailure(error);
  } finally {
    signal.removeEventListener("abort", abort);
    void close();
  }
};
