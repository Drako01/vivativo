import type { DatabaseCredential } from "../../contracts/src/credential";

/** Drivers substitute ambient defaults for an empty user name. */
export function requireUsername(credential: DatabaseCredential): void {
  if (!credential.username) throw new Error("database-username-required");
}
