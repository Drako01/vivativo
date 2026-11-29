import { open } from "node:fs/promises";
import { parseDocument } from "yaml";
import {
  defaultDatabasePorts,
  type DatabaseEngine,
} from "../../contracts/src/database";
import type { Detection } from "../../contracts/src/adapter";

const images: Readonly<Record<string, DatabaseEngine>> = {
  postgres: "postgresql",
  "postgis/postgis": "postgresql",
  mysql: "mysql",
  mariadb: "mariadb",
  mongo: "mongodb",
  redis: "redis",
  "valkey/valkey": "valkey",
  "mcr.microsoft.com/mssql/server": "sqlserver",
};

const drivers: Readonly<Record<string, DatabaseEngine>> = {
  pg: "postgresql",
  postgres: "postgresql",
  mysql: "mysql",
  mysql2: "mysql",
  mariadb: "mariadb",
  mongodb: "mongodb",
  mongoose: "mongodb",
  redis: "redis",
  ioredis: "redis",
  "@valkey/valkey-glide": "valkey",
  mssql: "sqlserver",
  tedious: "sqlserver",
  sqlite3: "sqlite",
  "better-sqlite3": "sqlite",
  "@sqlite.org/sqlite-wasm": "sqlite",
};

export function databasesFromDependencies(names: string[]): DatabaseEngine[] {
  return [
    ...new Set(
      names.flatMap((name) =>
        Object.hasOwn(drivers, name) ? [drivers[name]!] : [],
      ),
    ),
  ].sort();
}

export function databaseFromImage(image: string): DatabaseEngine | undefined {
  if (!/^[a-zA-Z0-9_.:/@-]+$/.test(image)) return;
  const name = image
    .replace(/@sha256:[a-f0-9]{64}$/i, "")
    .replace(/:[^/:]+$/, "")
    .replace(/^(?:docker\.io\/|index\.docker\.io\/)(?:library\/)?/, "")
    .replace(/^library\//, "");
  return Object.hasOwn(images, name) ? images[name] : undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return;
  return value as Record<string, unknown>;
}

const loopbackReachable = new Set(["", "0.0.0.0", "127.0.0.1"]);

function mapping(entry: unknown) {
  if (typeof entry === "string") {
    const match =
      /^(?:(\d{1,3}(?:\.\d{1,3}){3}):)?(\d{1,5}):(\d{1,5})(?:\/tcp)?$/.exec(
        entry,
      );
    return match
      ? { ip: match[1] ?? "", published: match[2]!, target: match[3]! }
      : undefined;
  }
  const long = record(entry);
  if (!long || (long.protocol ?? "tcp") !== "tcp") return;
  return {
    ip: String(long.host_ip ?? ""),
    published: String(long.published ?? ""),
    target: String(long.target ?? ""),
  };
}

/** The single literal port that reaches the engine's standard container port. */
export function publishedPort(
  ports: unknown,
  containerPort: number,
): number | undefined {
  if (!Array.isArray(ports)) return;
  const found = new Set(
    ports.slice(0, 64).flatMap((entry) => {
      const item = mapping(entry);
      const port = Number(item?.published);
      return item &&
        loopbackReachable.has(item.ip) &&
        item.target === String(containerPort) &&
        /^\d+$/.test(item.published) &&
        port >= 1 &&
        port <= 65535
        ? [port]
        : [];
    }),
  );
  return found.size === 1 ? [...found][0] : undefined;
}

export function composeDatabases(source: string, path: string): Detection[] {
  if (Buffer.byteLength(source) > 256 * 1024) return [];
  const doc = parseDocument(source, { uniqueKeys: true, customTags: [] });
  if (doc.errors.length || doc.warnings.length) return [];
  let services: Record<string, unknown> | undefined;
  try {
    services = record(record(doc.toJS({ maxAliasCount: 0 }))?.services);
  } catch {
    return [];
  }
  if (!services) return [];
  const result: Detection[] = [];
  for (const [service, raw] of Object.entries(services).slice(0, 128)) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(service)) continue;
    const spec = record(raw);
    if (!spec || typeof spec.image !== "string" || Object.hasOwn(spec, "build"))
      continue;
    const engine = databaseFromImage(spec.image);
    if (!engine) continue;
    const databasePort =
      engine === "sqlite"
        ? undefined
        : publishedPort(spec.ports, defaultDatabasePorts[engine]);
    result.push({
      ...(databasePort ? { databasePort } : {}),
      path,
      kind: "database",
      confidence: "high",
      detail: "Static Compose image; runtime not verified",
      databaseEngine: engine,
      databaseSource: "compose",
      databaseService: service,
    });
  }
  return result;
}

export async function isSQLiteFile(path: string): Promise<boolean> {
  const handle = await open(path, "r");
  try {
    const info = await handle.stat();
    if (!info.isFile() || info.size < 16) return false;
    const header = Buffer.alloc(16);
    const { bytesRead } = await handle.read(header, 0, 16, 0);
    return bytesRead === 16 && header.equals(Buffer.from("SQLite format 3\0"));
  } finally {
    await handle.close();
  }
}
