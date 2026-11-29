import { Connection, Request } from "tedious";
import type { DatabaseProbe } from "./database-readiness";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../contracts/src/credential";
import { requireUsername } from "./database-user";
import { probeAttempt } from "./probe-attempt";

/** Server error numbers where waiting cannot help. Messages are discarded. */
const fatal: ReadonlyMap<unknown, string> = new Map([
  [229, "database-permission-denied"],
  [916, "database-permission-denied"],
  [4060, "database-not-found"],
  [18452, "database-authentication-failed"],
  [18456, "database-authentication-failed"],
]);

export function sqlServerFailure(numbers: readonly number[]): "retry" {
  // A missing database is reported together with a generic login failure.
  if (numbers.includes(4060)) throw new Error("database-not-found");
  for (const number of numbers) {
    const message = fatal.get(number);
    if (message) throw new Error(message);
  }
  return "retry";
}

export function sqlServerConnection(
  binding: CredentialBinding,
  credential: DatabaseCredential,
): Connection {
  return new Connection({
    server: binding.host,
    authentication: {
      type: "default",
      options: {
        userName: credential.username,
        password: credential.password,
      },
    },
    options: {
      port: binding.port,
      database: credential.database || "master",
      // Local servers use self-signed certificates; see SECURITY.md.
      encrypt: true,
      trustServerCertificate: true,
      serverName: "localhost",
      connectTimeout: 3000,
      requestTimeout: 1500,
      appName: "vivativo",
    },
  });
}

/** Authenticates with SQL authentication and runs one constant statement. */
export const probeSqlServer: DatabaseProbe = async (
  binding,
  credential,
  signal,
) => {
  requireUsername(credential);
  return probeAttempt(signal, 4000, (settle) => {
    const connection = sqlServerConnection(binding, credential);
    const numbers: number[] = [];
    connection.on("errorMessage", (token) => numbers.push(token.number));
    connection.on("error", () => undefined);
    const failed = () => settle(() => sqlServerFailure(numbers));
    connection.connect((error) => {
      if (error) return failed();
      connection.execSql(
        new Request("SELECT 1", (failure) =>
          failure ? failed() : settle(() => "ready"),
        ),
      );
    });
    return () => connection.close();
  });
};
