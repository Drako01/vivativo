import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RestartBudget,
  stableRunMs,
} from "../packages/core/src/restart-budget";
import { serviceSchema } from "../packages/contracts/src/manifest";

test("retries back off exponentially and are bounded", () => {
  const budget = new RestartBudget({ maxRetries: 3, backoffMs: 500 });
  assert.deepEqual(
    [budget.next(), budget.next(), budget.next(), budget.next()],
    [500, 1000, 2000, undefined],
  );
  budget.reset();
  assert.equal(budget.next(), 500);
});

test("only a stable run earns retries back and delays are capped", () => {
  let now = 1000;
  const budget = new RestartBudget(
    { maxRetries: 1, backoffMs: 60000 },
    () => now,
  );
  assert.equal(budget.next(), 60000);
  budget.ready();
  now += stableRunMs - 1;
  assert.equal(budget.next(), undefined);
  budget.ready();
  now += stableRunMs;
  assert.equal(budget.next(), 60000);
});

test("restart policy is limited to managed command services", () => {
  const restart = { maxRetries: 2 };
  assert.equal(
    serviceSchema.parse({
      adapter: "command",
      exec: { file: "node" },
      restart,
    }).restart?.backoffMs,
    1000,
  );
  for (const invalid of [
    { adapter: "command", exec: { file: "node" }, kind: "job", restart },
    {
      adapter: "web-preview",
      mode: "attach",
      url: "http://127.0.0.1",
      restart,
    },
    {
      adapter: "docker-compose",
      compose: { file: "compose.yaml", service: "db" },
      restart,
    },
    {
      adapter: "command",
      exec: { file: "node" },
      restart: { maxRetries: 11 },
    },
  ])
    assert.equal(serviceSchema.safeParse(invalid).success, false);
});
