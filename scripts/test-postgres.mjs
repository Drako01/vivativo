// Runs the PostgreSQL fixture tests against a throwaway container that is
// published on a random loopback port and removed afterwards.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const image = "postgres:17.6-alpine";
const password = randomBytes(24).toString("hex");
const docker = (args, options = {}) =>
  execFileSync("docker", args, { encoding: "utf8", ...options });

const id = docker(
  [
    "run",
    "--detach",
    "--rm",
    "--publish",
    "127.0.0.1::5432",
    "--env",
    "POSTGRES_PASSWORD",
    image,
  ],
  { env: { ...process.env, POSTGRES_PASSWORD: password } },
).trim();
try {
  const port = docker(["port", id, "5432/tcp"]).trim().split(":").at(-1);
  execFileSync(
    process.execPath,
    ["--import", "tsx", "--test", "tests/integration/postgres.test.ts"],
    {
      stdio: "inherit",
      timeout: 120000,
      env: {
        ...process.env,
        VIVATIVO_TEST_POSTGRES_PORT: port,
        VIVATIVO_TEST_POSTGRES_PASSWORD: password,
      },
    },
  );
} finally {
  // Only the container created by this run.
  docker(["rm", "--force", "--volumes", id]);
}
