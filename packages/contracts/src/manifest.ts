import { parseDocument } from "yaml";
import { z } from "zod";
import { serverDatabaseSchema } from "./database";

export const serviceIdPattern = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const name = z.string().regex(serviceIdPattern);
const command = z
  .object({
    file: z.string().min(1).max(512),
    args: z.array(z.string().max(4096)).max(128).default([]),
  })
  .strict();
const composeTarget = z
  .object({
    file: z.string().min(1).max(512),
    service: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/),
  })
  .strict();
const localUrl = z
  .string()
  .url()
  .refine((value) => {
    const u = new URL(value);
    return (
      ["http:", "https:"].includes(u.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) &&
      !u.username &&
      !u.password
    );
  }, "Only loopback HTTP(S) destinations are allowed");
const probe = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("http"),
      url: localUrl,
      status: z.number().int().min(100).max(599).default(200),
    })
    .strict(),
  z
    .object({
      type: z.literal("tcp"),
      port: z.number().int().min(1).max(65535),
      host: z.enum(["127.0.0.1", "::1"]).default("127.0.0.1"),
    })
    .strict(),
  z.object({ type: z.literal("command"), exec: command }).strict(),
]);
export type CommandSpec = z.infer<typeof command>;

/** Commands that readiness checks would execute. */
export function healthCommands(
  health: z.infer<typeof probe> | { all: z.infer<typeof probe>[] } | undefined,
): CommandSpec[] {
  if (!health) return [];
  return ("all" in health ? health.all : [health]).flatMap((item) =>
    item.type === "command" ? [item.exec] : [],
  );
}

/** The external program a managed service runs, as shown for approval. */
export function serviceCommand(spec: {
  exec?: CommandSpec;
  go?: { package: string };
}): CommandSpec | undefined {
  if (spec.go) return { file: "go", args: ["build", spec.go.package] };
  return spec.exec;
}

export const serviceSchema = z
  .object({
    kind: z.enum(["service", "job", "device"]).default("service"),
    adapter: z.enum([
      "command",
      "go",
      "nextjs",
      "node",
      "web-preview",
      "android-native",
      "docker-compose",
      "database",
    ]),
    databaseEngine: serverDatabaseSchema.optional(),
    cwd: z.string().default("."),
    exec: command.optional(),
    compose: composeTarget.optional(),
    /** A job that changes data and needs its own approval. */
    migration: z.boolean().optional(),
    go: z
      .object({
        // A relative package directory; never an option or a wildcard.
        package: z
          .string()
          .max(256)
          .regex(/^\.(?:\/(?!\.{1,3}(?:\/|$))[A-Za-z0-9_.-]+)*$/),
        args: z.array(z.string().max(4096)).max(128).default([]),
      })
      .strict()
      .optional(),
    restart: z
      .object({
        maxRetries: z.number().int().min(1).max(10),
        backoffMs: z.number().int().min(100).max(60000).default(1000),
      })
      .strict()
      .optional(),
    mode: z.enum(["managed", "attach"]).default("managed"),
    dependsOn: z
      .array(
        z
          .object({
            service: name,
            condition: z.enum(["started", "healthy", "completed"]),
          })
          .strict(),
      )
      .max(64)
      .default([]),
    health: z
      .union([probe, z.object({ all: z.array(probe).min(1).max(16) }).strict()])
      .optional(),
    timeoutMs: z.number().int().min(100).max(600000).default(30000),
    url: localUrl.optional(),
    watch: z
      .object({
        strategy: z.enum([
          "native-hmr",
          "restart",
          "incremental-redeploy",
          "manual-review",
          "none",
        ]),
        include: z.array(z.string()).default([]),
        exclude: z.array(z.string()).default([]),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((s, ctx) => {
    if (
      s.mode === "managed" &&
      !serviceCommand(s) &&
      !["android-native", "docker-compose"].includes(s.adapter)
    )
      ctx.addIssue({
        code: "custom",
        message: "Managed service requires exec",
      });
    if (s.adapter === "docker-compose") {
      if (!s.compose || s.exec || s.mode !== "managed" || s.kind !== "service")
        ctx.addIssue({
          code: "custom",
          message:
            "Compose requires a managed service with compose and no exec",
        });
    } else if (s.compose) {
      ctx.addIssue({
        code: "custom",
        message: "Compose target requires the docker-compose adapter",
      });
    }
    if (s.migration && (s.kind !== "job" || !serviceCommand(s)))
      ctx.addIssue({
        code: "custom",
        message: "Migration requires a command job",
      });
    if (
      s.go &&
      (s.adapter !== "go" ||
        s.exec ||
        s.mode !== "managed" ||
        s.kind !== "service")
    )
      ctx.addIssue({
        code: "custom",
        message: "The go block requires a managed go service without exec",
      });
    if (
      s.restart &&
      (s.mode !== "managed" || s.kind !== "service" || !serviceCommand(s))
    )
      ctx.addIssue({
        code: "custom",
        message: "Restart policy requires a managed command service",
      });
    // Next.js reloads by itself; a second watcher would only fight it.
    if (
      s.adapter === "nextjs" &&
      s.watch &&
      !["native-hmr", "manual-review", "none"].includes(s.watch.strategy)
    )
      ctx.addIssue({
        code: "custom",
        message: "Next.js uses its native reload",
      });
    if (s.adapter === "web-preview" && (s.mode !== "attach" || !s.url))
      ctx.addIssue({
        code: "custom",
        message: "Web preview requires attach and url",
      });
    if (s.adapter === "database") {
      if (
        !s.databaseEngine ||
        s.mode !== "attach" ||
        s.kind !== "service" ||
        !s.health ||
        !("type" in s.health) ||
        s.health.type !== "tcp" ||
        s.url ||
        s.watch
      )
        ctx.addIssue({
          code: "custom",
          message: "Database attach requires an engine and explicit TCP probe",
        });
    } else if (s.databaseEngine) {
      ctx.addIssue({
        code: "custom",
        message: "Database engine requires database adapter",
      });
    }
    if (s.mode === "attach" && healthCommands(s.health).length)
      ctx.addIssue({
        code: "custom",
        message: "Attach must not execute commands",
      });
    if (s.mode === "attach" && s.exec)
      ctx.addIssue({
        code: "custom",
        message: "Attach must not execute commands",
      });
  });
export const manifestSchema = z
  .object({
    version: z.literal(1),
    workspace: z
      .object({ name: z.string().min(1).max(128), defaultProfile: name })
      .strict(),
    profiles: z.record(
      name,
      z.object({ services: z.array(name).min(1).max(64) }).strict(),
    ),
    services: z.record(name, serviceSchema),
  })
  .strict();
export type Manifest = z.infer<typeof manifestSchema>;
export type ServiceSpec = z.infer<typeof serviceSchema>;
export type HealthSpec = NonNullable<ServiceSpec["health"]>;
export function parseManifest(text: string): Manifest {
  if (Buffer.byteLength(text) > 256 * 1024) throw new Error("config-too-large");
  const doc = parseDocument(text, {
    uniqueKeys: true,
    strict: true,
    customTags: [],
  });
  if (doc.errors.length || doc.warnings.length)
    throw new Error("config-invalid");
  const raw: unknown = doc.toJS({ maxAliasCount: 0 });
  const manifest = manifestSchema.parse(raw);
  if (
    Object.keys(manifest.services).length > 64 ||
    Object.keys(manifest.profiles).length > 32
  )
    throw new Error("config-too-large");
  if (!Object.hasOwn(manifest.profiles, manifest.workspace.defaultProfile))
    throw new Error("default-profile-missing");
  for (const p of Object.values(manifest.profiles)) {
    if (new Set(p.services).size !== p.services.length)
      throw new Error("duplicate-profile-service");
    for (const id of p.services)
      if (!Object.hasOwn(manifest.services, id))
        throw new Error("unknown-profile-service");
  }
  return manifest;
}
