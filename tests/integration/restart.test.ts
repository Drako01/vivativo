import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { Session } from "../../packages/core/src/session";

// Windows managed services need the packaged supervisor, covered separately.
const skip = process.platform === "win32";

function session(maxRetries: number, backoffMs: number) {
  const manifest = parseManifest(
    JSON.stringify({
      version: 1,
      workspace: { name: "r", defaultProfile: "dev" },
      profiles: { dev: { services: ["api"] } },
      services: {
        api: {
          adapter: "command",
          exec: {
            file: process.execPath,
            args: ["-e", "console.log('boot');setTimeout(()=>{},150)"],
          },
          restart: { maxRetries, backoffMs },
        },
      },
    }),
  );
  let boots = 0;
  const run = new Session(
    process.cwd(),
    manifest,
    "dev",
    () => {},
    (_, line) => {
      boots += line.split("boot").length - 1;
    },
  );
  return { run, boots: () => boots };
}

async function until(check: () => boolean) {
  for (let i = 0; i < 200 && !check(); i++) await delay(50);
  assert.ok(check(), "condition not reached");
}

test("a crashing service is retried up to its limit", { skip }, async () => {
  const { run, boots } = session(2, 100);
  await run.start();
  await until(() => run.states.get("api")?.error === "restart-limit-reached");
  assert.equal(boots(), 3);
  await run.stop();
});

test("stop during backoff cancels the pending restart", { skip }, async () => {
  const { run, boots } = session(5, 5000);
  await run.start();
  await until(() => run.states.get("api")?.phase === "reloading");
  await run.stop();
  await delay(300);
  assert.equal(boots(), 1);
  assert.equal(run.states.get("api")?.phase, "stopped");
});
