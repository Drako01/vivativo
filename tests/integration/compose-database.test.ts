import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { review } from "../../packages/core/src/approval";
import { Session } from "../../packages/core/src/session";
import { databaseCheck } from "../../packages/runtime/src/database-readiness";
import { freePort } from "./free-port";
import { sessionOptions, supervisorMissing } from "./windows-runtime";

// Uses a real engine; scripts/test-databases.mjs provides the image.
const engine = process.env.VIVATIVO_TEST_COMPOSE_ENGINE as
  | "postgresql"
  | "mysql"
  | undefined;
const image = process.env.VIVATIVO_TEST_COMPOSE_DB_IMAGE;

const engines = {
  postgresql: {
    port: 5432,
    user: "postgres",
    data: "/var/lib/postgresql/data",
    variable: "POSTGRES_PASSWORD",
    health: "pg_isready -U postgres",
    sql: (statement: string) => ["psql", "-U", "postgres", "-tAc", statement],
  },
  mysql: {
    port: 3306,
    user: "root",
    data: "/var/lib/mysql",
    variable: "MYSQL_ROOT_PASSWORD",
    health: "mysqladmin ping -h 127.0.0.1 -p$$MYSQL_ROOT_PASSWORD --silent",
    sql: (statement: string) => [
      "sh",
      "-c",
      `MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N -e "${statement}"`,
    ],
  },
};

test(
  `real Compose ${engine}: readiness gates dependents and data persists`,
  { skip: !engine || !image || supervisorMissing, timeout: 540000 },
  async () => {
    const database = engines[engine!];
    const project = "vivativo-test-" + randomBytes(6).toString("hex");
    const root = await realpath(
      await mkdtemp(join(tmpdir(), "vivativo-compose-db-")),
    );
    const password = randomBytes(18).toString("hex") + "Aa1";
    const port = await freePort();
    const compose = (...args: string[]) =>
      execFileSync("docker", ["compose", ...args], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 180000,
      });
    const query = (statement: string) =>
      compose("exec", "-T", "db", ...database.sql(statement)).trim();
    // The password lives in .env, which the approval digest covers.
    await writeFile(join(root, ".env"), `DB_PASSWORD=${password}\n`);
    await writeFile(
      join(root, "compose.yaml"),
      [
        `name: ${project}`,
        "services:",
        "  db:",
        `    image: ${image}`,
        "    environment:",
        `      ${database.variable}: \${DB_PASSWORD}`,
        `    ports: ["127.0.0.1:${port}:${database.port}"]`,
        `    volumes: [data:${database.data}]`,
        "    healthcheck:",
        `      test: ["CMD-SHELL", ${JSON.stringify(database.health)}]`,
        "      interval: 2s",
        "      retries: 90",
        "volumes:",
        "  data: {}",
        "",
      ].join("\n"),
    );
    await writeFile(
      join(root, "api.js"),
      "require('fs').appendFileSync('api-runs', 'run;')",
    );
    const source = JSON.stringify({
      version: 1,
      workspace: { name: "db", defaultProfile: "dev" },
      profiles: { dev: { services: ["db", "ready", "api"] } },
      services: {
        db: {
          adapter: "docker-compose",
          timeoutMs: 300000,
          compose: { file: "compose.yaml", service: "db" },
        },
        ready: {
          adapter: "database",
          databaseEngine: engine,
          mode: "attach",
          timeoutMs: 300000,
          health: { type: "tcp", port },
          dependsOn: [{ service: "db", condition: "started" }],
        },
        api: {
          kind: "job",
          adapter: "command",
          exec: { file: process.execPath, args: ["api.js"] },
          dependsOn: [{ service: "ready", condition: "healthy" }],
        },
      },
    });
    const manifest = parseManifest(source);
    const logged: string[] = [];
    const start = async () => {
      const plan = await review(root, manifest, "dev", source);
      const session = new Session(
        root,
        manifest,
        "dev",
        () => {},
        (id, line) => logged.push(`${id}: ${line}`),
        {
          ...sessionOptions(plan),
          checkDatabase: databaseCheck({
            load: async () => ({ username: database.user, password }),
          }),
        },
      );
      await session.start();
      for (const id of ["db", "ready", "api"])
        assert.equal(session.states.get(id)?.error, undefined, id);
      return session;
    };
    try {
      const first = await start();
      assert.equal(first.states.get("db")?.ownership, "managed");
      query("CREATE DATABASE kept_by_vivativo");
      await first.stop();
      assert.equal(
        compose("ps", "--services", "--status", "running").trim(),
        "",
      );
      const second = await start();
      assert.match(
        query(
          engine === "mysql"
            ? "SHOW DATABASES"
            : "SELECT datname FROM pg_database",
        ),
        /kept_by_vivativo/,
      );
      await second.stop();
      // Container output reached the unified log, without the password.
      assert.ok(logged.some((line) => line.startsWith("db: ")));
      assert.ok(!logged.join("\n").includes(password));
    } finally {
      // Removes only the uniquely named project created by this test.
      compose("down", "--volumes", "--timeout", "10");
      await rm(root, { recursive: true, force: true });
    }
  },
);
