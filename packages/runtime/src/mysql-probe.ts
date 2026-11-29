import { createConnection } from "mysql2";
import type { DatabaseProbe } from "./database-readiness";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../contracts/src/credential";
import { requireUsername } from "./database-user";
import { probeAttempt } from "./probe-attempt";

/** Server error numbers where waiting cannot help. Messages are discarded. */
const fatal: ReadonlyMap<unknown, string> = new Map([
  [1044, "database-permission-denied"],
  [1045, "database-authentication-failed"],
  [1049, "database-not-found"],
  [1251, "database-authentication-failed"],
  [1698, "database-authentication-failed"],
]);

export function mysqlFailure(error: unknown): "retry" {
  const details = (error ?? {}) as { errno?: unknown; code?: unknown };
  if (details.code === "MYSQL_CLEAR_PASSWORD_NOT_ENABLED")
    throw new Error("database-authentication-method-rejected");
  const message = fatal.get(details.errno);
  if (message) throw new Error(message);
  return "retry";
}

/** A connection with the unsafe protocol features switched off. */
export function mysqlConnection(
  binding: CredentialBinding,
  credential: DatabaseCredential,
) {
  return createConnection({
    host: binding.host,
    port: binding.port,
    user: credential.username,
    password: credential.password,
    database: credential.database || undefined,
    connectTimeout: 1500,
    enableCleartextPlugin: false,
    multipleStatements: false,
    // A server must not be able to request local files.
    flags: ["-LOCAL_FILES"],
  });
}

/** Authenticates and runs one constant statement on MySQL or MariaDB. */
export const probeMysql: DatabaseProbe = async (
  binding,
  credential,
  signal,
) => {
  requireUsername(credential);
  return probeAttempt(signal, 3000, (settle) => {
    const connection = mysqlConnection(binding, credential);
    const failed = (error: unknown) => settle(() => mysqlFailure(error));
    connection.on("error", failed);
    connection.query({ sql: "SELECT 1", timeout: 1500 }, (error) =>
      error ? failed(error) : settle(() => "ready"),
    );
    return () => connection.destroy();
  });
};
