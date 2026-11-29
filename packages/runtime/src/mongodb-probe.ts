import { MongoClient } from "mongodb";
import type { DatabaseProbe } from "./database-readiness";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../contracts/src/credential";
import { requireUsername } from "./database-user";
import { probeAttempt } from "./probe-attempt";

/** Server error codes where waiting cannot help. Messages are discarded. */
const fatal: ReadonlyMap<unknown, string> = new Map([
  [13, "database-permission-denied"],
  [18, "database-authentication-failed"],
]);

export function mongoFailure(error: unknown): "retry" {
  const message = fatal.get((error as { code?: unknown } | undefined)?.code);
  if (message) throw new Error(message);
  return "retry";
}

/** A client that talks only to the approved server. */
export function mongoClient(
  binding: CredentialBinding,
  credential: DatabaseCredential,
): MongoClient {
  const host = binding.host === "::1" ? "[::1]" : binding.host;
  // Credentials stay out of the connection string.
  return new MongoClient(`mongodb://${host}:${binding.port}/`, {
    auth: { username: credential.username, password: credential.password },
    authSource: credential.database || "admin",
    // Never follow replica set members to other addresses.
    directConnection: true,
    tls: false,
    maxPoolSize: 1,
    connectTimeoutMS: 1500,
    serverSelectionTimeoutMS: 1500,
    appName: "vivativo",
  });
}

/**
 * Authenticates against one server and sends `ping`. The credential's database
 * is the authentication database, `admin` by default.
 */
export const probeMongodb: DatabaseProbe = async (
  binding,
  credential,
  signal,
) => {
  requireUsername(credential);
  const authSource = credential.database || "admin";
  return probeAttempt(signal, 3000, (settle) => {
    const client = mongoClient(binding, credential);
    client
      .db(authSource)
      .command({ ping: 1 })
      .then(
        () => settle(() => "ready"),
        (error: unknown) => settle(() => mongoFailure(error)),
      );
    return () => void client.close().catch(() => undefined);
  });
};
