// Runs the database fixture tests against throwaway containers that are
// published on random loopback ports and removed afterwards.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const fixtures = [
  {
    engine: "postgresql",
    image: "postgres:17.6-alpine",
    port: 5432,
    options: (password) => ({
      args: ["--env", "POSTGRES_PASSWORD"],
      env: { POSTGRES_PASSWORD: password },
      command: [],
    }),
  },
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
        timeout: 120000,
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
