// Read-only inspection: the names of tables or collections, or key counts.
// Records, column values and keys are never read.
import { connect } from "node:net";
import { Request } from "tedious";
import type { AuthenticatedEngine } from "../../contracts/src/database";
import type {
  CredentialBinding,
  DatabaseCredential,
} from "../../contracts/src/credential";
import { requireUsername } from "./database-user";
import { postgresClient, postgresFailure } from "./postgres-probe";
import { mysqlConnection, mysqlFailure } from "./mysql-probe";
import { mongoClient, mongoFailure } from "./mongodb-probe";
import { sqlServerConnection, sqlServerFailure } from "./sqlserver-probe";
import { authCommand, encodeCommand } from "./redis-probe";

export const MAX_NAMES = 200;
const rows = MAX_NAMES + 1;

type Inspector = (
  binding: CredentialBinding,
  credential: DatabaseCredential,
  signal: AbortSignal,
) => Promise<string[]>;

/** Keeps a failure's fixed code; anything else becomes one generic code. */
function fail(classify: () => unknown): never {
  classify();
  throw new Error("database-inspection-failed");
}

const postgres: Inspector = async (binding, credential, signal) => {
  requireUsername(credential);
  const client = postgresClient(binding, credential, "vivativo-inspect");
  client.on("error", () => undefined);
  const stop = () => void client.end().catch(() => undefined);
  signal.addEventListener("abort", stop, { once: true });
  try {
    await client.connect();
    await client.query("BEGIN READ ONLY");
    const result = await client.query<{ name: string }>(
      `SELECT table_schema || '.' || table_name AS name
       FROM information_schema.tables
       WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
       ORDER BY 1 LIMIT ${rows}`,
    );
    await client.query("ROLLBACK");
    return result.rows.map((row) => row.name);
  } catch (error) {
    signal.throwIfAborted();
    return fail(() => postgresFailure(error));
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
};

const mysql: Inspector = async (binding, credential, signal) => {
  requireUsername(credential);
  const connection = mysqlConnection(binding, credential);
  connection.on("error", () => undefined);
  const stop = () => connection.destroy();
  signal.addEventListener("abort", stop, { once: true });
  const query = (sql: string, values: unknown[] = []) =>
    new Promise<unknown>((resolve, reject) =>
      connection.query({ sql, values, timeout: 3000 }, (error, result) =>
        error ? reject(error) : resolve(result),
      ),
    );
  try {
    await query("START TRANSACTION READ ONLY");
    const result = (await query(
      `SELECT CONCAT(table_schema, '.', table_name) AS name
       FROM information_schema.tables
       WHERE table_schema NOT IN
         ('mysql', 'sys', 'performance_schema', 'information_schema')
         AND (? IS NULL OR table_schema = ?)
       ORDER BY 1 LIMIT ${rows}`,
      [credential.database || null, credential.database || null],
    )) as { name: string }[];
    return result.map((row) => row.name);
  } catch (error) {
    signal.throwIfAborted();
    return fail(() => mysqlFailure(error));
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
};

const mongodb: Inspector = async (binding, credential, signal) => {
  requireUsername(credential);
  const client = mongoClient(binding, credential);
  const stop = () => void client.close().catch(() => undefined);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const { databases } = await client
      .db("admin")
      .admin()
      .listDatabases({ nameOnly: true });
    const names: string[] = [];
    for (const { name } of databases) {
      if (["admin", "config", "local"].includes(name)) continue;
      const collections = await client
        .db(name)
        .listCollections({}, { nameOnly: true })
        .toArray();
      names.push(...collections.map((item) => `${name}.${item.name}`));
      if (names.length >= rows) break;
    }
    return names.sort().slice(0, rows);
  } catch (error) {
    signal.throwIfAborted();
    return fail(() => mongoFailure(error));
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
};

const sqlserver: Inspector = async (binding, credential, signal) => {
  requireUsername(credential);
  const connection = sqlServerConnection(binding, credential);
  const numbers: number[] = [];
  connection.on("errorMessage", (token) => numbers.push(token.number));
  connection.on("error", () => undefined);
  const stop = () => connection.close();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const names: string[] = [];
    await new Promise<void>((resolve, reject) => {
      connection.connect((error) => {
        if (error) return reject(error);
        const request = new Request(
          `SELECT TOP ${rows} TABLE_SCHEMA + '.' + TABLE_NAME
           FROM INFORMATION_SCHEMA.TABLES ORDER BY 1`,
          (failure) => (failure ? reject(failure) : resolve()),
        );
        request.on("row", (columns: { value: unknown }[]) => {
          names.push(String(columns[0]?.value));
        });
        connection.execSql(request);
      });
    });
    return names;
  } catch {
    signal.throwIfAborted();
    return fail(() => sqlServerFailure(numbers));
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
};

/** `db0:keys=3,...` lines become counts; key names are never requested. */
export function parseKeyspace(reply: string): string[] {
  return [...reply.matchAll(/^(db\d+):keys=(\d+)/gm)].map(
    (match) => `${match[1]}: ${match[2]} keys`,
  );
}

const redis: Inspector = (binding, credential, signal) =>
  new Promise((resolve, reject) => {
    const socket = connect({ host: binding.host, port: binding.port });
    let reply = "";
    const bounded = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
    const finish = (names?: string[]) => {
      bounded.removeEventListener("abort", abort);
      socket.destroy();
      if (names) resolve(names);
      else reject(new Error("database-inspection-failed"));
    };
    const abort = () => finish();
    bounded.addEventListener("abort", abort, { once: true });
    socket.setEncoding("utf8");
    socket.once("connect", () =>
      socket.write(
        encodeCommand(authCommand(credential)) +
          encodeCommand(["INFO", "keyspace"]),
      ),
    );
    socket.on("data", (chunk: string) => {
      reply += chunk;
      // "+OK" and then a bulk string: its length line and that many bytes.
      const bulk = /^\+OK\r\n\$(\d+)\r\n/.exec(reply);
      if (reply.length > 65536 || reply.startsWith("-")) return finish();
      if (
        bulk &&
        Buffer.byteLength(reply.slice(bulk[0].length)) >= Number(bulk[1]) + 2
      )
        finish(parseKeyspace(reply.slice(bulk[0].length)));
    });
    socket.once("error", () => finish());
    socket.once("close", () => finish());
  });

const inspectors: Readonly<Record<AuthenticatedEngine, Inspector>> = {
  postgresql: postgres,
  mysql,
  mariadb: mysql,
  mongodb,
  sqlserver,
  redis,
  valkey: redis,
};

export async function inspectDatabase(
  engine: AuthenticatedEngine,
  binding: CredentialBinding,
  credential: DatabaseCredential,
  signal: AbortSignal,
): Promise<{ names: string[]; truncated: boolean }> {
  signal.throwIfAborted();
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(20000)]);
  const names = await inspectors[engine](binding, credential, bounded);
  return {
    names: names.slice(0, MAX_NAMES),
    truncated: names.length > MAX_NAMES,
  };
}
