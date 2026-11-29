import { z } from "zod";

export const serverDatabaseSchema = z.enum([
  "postgresql",
  "mysql",
  "mariadb",
  "mongodb",
  "redis",
  "valkey",
  "sqlserver",
]);

export type ServerDatabase = z.infer<typeof serverDatabaseSchema>;
export type DatabaseEngine = ServerDatabase | "sqlite";

/** Engines whose readiness can be proven with an authenticated query. */
export const authenticatedEngines = [
  "postgresql",
  "mysql",
  "mariadb",
  "mongodb",
  "redis",
  "valkey",
  "sqlserver",
] as const;
export type AuthenticatedEngine = (typeof authenticatedEngines)[number];

export function supportsAuthenticatedReadiness(
  engine: string | undefined,
): engine is AuthenticatedEngine {
  return authenticatedEngines.some((item) => item === engine);
}

export const defaultDatabasePorts: Readonly<Record<ServerDatabase, number>> =
  Object.freeze({
    postgresql: 5432,
    mysql: 3306,
    mariadb: 3306,
    mongodb: 27017,
    redis: 6379,
    valkey: 6379,
    sqlserver: 1433,
  });
