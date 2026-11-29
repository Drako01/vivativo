import { Client } from "pg";
import type { DatabaseProbe } from "./database-readiness";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../contracts/src/credential";
import { requireUsername } from "./database-user";
import { probeAttempt } from "./probe-attempt";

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

/** A client for exactly the approved endpoint and the stored credential. */
export function postgresClient(
  binding: CredentialBinding,
  credential: DatabaseCredential,
  applicationName: string,
): Client {
  return new Client({
    host: binding.host,
    port: binding.port,
    user: credential.username,
    password: credential.password,
    database: credential.database || credential.username,
    ssl: false,
    application_name: applicationName,
    connectionTimeoutMillis: 1500,
    query_timeout: 1500,
  });
}

/** Authenticates and runs one constant read-only statement. */
export const probePostgres: DatabaseProbe = async (
  binding,
  credential,
  signal,
) => {
  // pg falls back to PG* environment variables for omitted or empty settings.
  requireUsername(credential);
  return probeAttempt(signal, 3000, (settle) => {
    const client = postgresClient(binding, credential, "vivativo-readiness");
    // Socket failures also reject the pending call; this keeps them handled.
    client.on("error", () => undefined);
    client
      .connect()
      .then(() => client.query("SELECT 1"))
      .then(
        () => settle(() => "ready"),
        (error: unknown) => settle(() => postgresFailure(error)),
      );
    return () => void client.end().catch(() => undefined);
  });
};
