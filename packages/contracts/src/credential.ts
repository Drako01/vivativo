import { z } from "zod";
import { serverDatabaseSchema } from "./database";
import type { ServiceSpec } from "./manifest";

const printable = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !/\p{Cc}/u.test(value));

export const credentialBindingSchema = z
  .object({
    engine: serverDatabaseSchema,
    host: z.enum(["127.0.0.1", "::1"]),
    port: z.number().int().min(1).max(65535),
  })
  .strict();
export type CredentialBinding = z.infer<typeof credentialBindingSchema>;

export const databaseCredentialSchema = z
  .object({
    username: printable(256),
    password: printable(4096).refine((value) => value.length > 0),
    database: printable(128).optional(),
  })
  .strict();
export type DatabaseCredential = z.infer<typeof databaseCredentialSchema>;

/** Endpoint a credential may be sent to; undefined for non-database services. */
export function credentialBinding(
  spec: ServiceSpec,
): CredentialBinding | undefined {
  const health = spec.health;
  if (
    spec.adapter !== "database" ||
    !spec.databaseEngine ||
    !health ||
    !("type" in health) ||
    health.type !== "tcp"
  )
    return;
  return {
    engine: spec.databaseEngine,
    host: health.host,
    port: health.port,
  };
}
