// Runs the database and Compose fixture tests against throwaway containers.
// Databases use random loopback ports; everything created here is removed.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

// Engines whose official image takes the administrator password from the
// environment; the value is never placed on the docker command line.
const passwordFromEnvironment = (
  engine,
  image,
  port,
  variable,
  extra = [],
) => ({
  engine,
  image,
  port,
  options: (password) => ({
    args: [...extra, "--env", variable],
    env: { [variable]: password },
    command: [],
  }),
});
const fixtures = [
  passwordFromEnvironment(
    "postgresql",
    "postgres:17.6-alpine",
    5432,
    "POSTGRES_PASSWORD",
  ),
  passwordFromEnvironment("mysql", "mysql:8.4.6", 3306, "MYSQL_ROOT_PASSWORD"),
  passwordFromEnvironment(
    "mariadb",
    "mariadb:11.8.3",
    3306,
    "MARIADB_ROOT_PASSWORD",
  ),
  passwordFromEnvironment(
    "mongodb",
    "mongo:8.0.13",
    27017,
    "MONGO_INITDB_ROOT_PASSWORD",
    ["--env", "MONGO_INITDB_ROOT_USERNAME=root"],
  ),
  ...["redis:7.4.5-alpine", "valkey/valkey:8.1.3-alpine"].map((image) => {
    const engine = image.startsWith("redis") ? "redis" : "valkey";
    return {
      engine,
      image,
      port: 6379,
      options: (password) => ({
        args: [],
        env: {},
        command: [`${engine}-server`, "--requirepass", password],
      }),
    };
  }),
];
const docker = (args, options = {}) =>
  execFileSync("docker", args, { encoding: "utf8", ...options });

for (const fixture of fixtures) {
  const password = randomBytes(24).toString("hex");
  const { args, env, command } = fixture.options(password);
  const id = docker(
    [
      "run",
      "--detach",
      "--rm",
      "--publish",
      `127.0.0.1::${fixture.port}`,
      ...args,
      fixture.image,
      ...command,
    ],
    { env: { ...process.env, ...env } },
  ).trim();
  try {
    const port = docker(["port", id, `${fixture.port}/tcp`])
      .trim()
      .split(":")
      .at(-1);
    console.log(`Fixture: ${fixture.engine} (${fixture.image})`);
    execFileSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--test",
        "tests/integration/database-fixtures.test.ts",
      ],
      {
        stdio: "inherit",
        timeout: 180000,
        env: {
          ...process.env,
          VIVATIVO_TEST_DB_ENGINE: fixture.engine,
          VIVATIVO_TEST_DB_PORT: port,
          VIVATIVO_TEST_DB_PASSWORD: password,
        },
      },
    );
  } finally {
    // Only the container created by this run.
    docker(["rm", "--force", "--volumes", id]);
  }
}

// The Redis image pulled above also backs the real Compose lifecycle test.
const composeImage = fixtures.find((item) => item.engine === "redis").image;
execFileSync(
  process.execPath,
  ["--import", "tsx", "--test", "tests/integration/compose.test.ts"],
  {
    stdio: "inherit",
    timeout: 300000,
    env: { ...process.env, VIVATIVO_TEST_COMPOSE_IMAGE: composeImage },
  },
);
