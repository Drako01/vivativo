import { setTimeout as delay } from "node:timers/promises";
import {
  supportsAuthenticatedReadiness,
  type AuthenticatedEngine,
} from "../../contracts/src/database";
import {
  credentialBinding,
  type CredentialBinding,
  type DatabaseCredential,
} from "../../contracts/src/credential";
import type { Manifest, ServiceSpec } from "../../contracts/src/manifest";
import { probePostgres } from "./postgres-probe";
import { probeRedis } from "./redis-probe";
import { probeMysql } from "./mysql-probe";
import { probeMongodb } from "./mongodb-probe";
import { probeSqlServer } from "./sqlserver-probe";

/**
 * "retry" covers a server that is not accepting queries yet. Any other failure
 * is thrown as a fixed code and must not be retried.
 */
export type DatabaseProbe = (
  binding: CredentialBinding,
  credential: DatabaseCredential,
  signal: AbortSignal,
) => Promise<"ready" | "retry">;

export type DatabaseVerdict =
  | { verified: true }
  | {
      verified: false;
      reason: "database-engine-not-supported" | "database-credential-missing";
    };

export type DatabaseCheck = (
  service: string,
  spec: ServiceSpec,
  signal: AbortSignal,
) => Promise<DatabaseVerdict>;

export interface CredentialSource {
  load(
    service: string,
    binding: CredentialBinding,
  ): Promise<DatabaseCredential | undefined>;
}

const probes: Readonly<Record<AuthenticatedEngine, DatabaseProbe>> = {
  postgresql: probePostgres,
  mysql: probeMysql,
  mariadb: probeMysql,
  mongodb: probeMongodb,
  sqlserver: probeSqlServer,
  redis: probeRedis,
  valkey: probeRedis,
};

/** Endpoints that a start of these services would send a stored credential to. */
export function credentialRecipients(
  manifest: Manifest,
  services: readonly string[],
  stored: readonly string[],
): string[] {
  return services.flatMap((id) => {
    const binding = credentialBinding(manifest.services[id]!);
    return binding &&
      stored.includes(id) &&
      supportsAuthenticatedReadiness(binding.engine)
      ? [`${id} (${binding.engine} ${binding.host}:${binding.port})`]
      : [];
  });
}

export function databaseCheck(
  credentials: CredentialSource,
  available: Readonly<
    Partial<Record<AuthenticatedEngine, DatabaseProbe>>
  > = probes,
): DatabaseCheck {
  return async (service, spec, signal) => {
    const binding = credentialBinding(spec);
    if (!binding || !supportsAuthenticatedReadiness(binding.engine))
      return { verified: false, reason: "database-engine-not-supported" };
    const credential = await credentials.load(service, binding);
    if (!credential)
      return { verified: false, reason: "database-credential-missing" };
    const probe = available[binding.engine];
    if (!probe)
      return { verified: false, reason: "database-engine-not-supported" };
    const bounded = AbortSignal.any([
      signal,
      AbortSignal.timeout(spec.timeoutMs),
    ]);
    let interval = 100;
    while (!bounded.aborted) {
      if ((await probe(binding, credential, bounded)) === "ready") {
        signal.throwIfAborted();
        return { verified: true };
      }
      await delay(interval, undefined, { signal: bounded }).catch(
        () => undefined,
      );
      interval = Math.min(interval * 2, 1500);
    }
    signal.throwIfAborted();
    throw new Error("database-readiness-timeout");
  };
}
