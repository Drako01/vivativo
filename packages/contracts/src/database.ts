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
