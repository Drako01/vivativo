import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { schedule, serialQueue } from "../packages/core/src/scheduler";

const graph: Record<string, string[]> = {
  db: [],
  cache: [],
  mail: [],
  api: ["db", "cache"],
  web: ["api"],
};
const order = ["db", "cache", "mail", "api", "web"];

async function trace(limit: number) {
  const events: string[] = [];
  let active = 0;
  let peak = 0;
  await schedule(
    order,
    (id) => graph[id]!,
    limit,
    async (id) => {
      events.push("start " + id);
      peak = Math.max(peak, ++active);
      await delay(id === "db" ? 40 : 10);
      active--;
      events.push("end " + id);
    },
  );
  return { events, peak };
}

test("independent nodes overlap within the limit", async () => {
  for (const limit of [1, 2, 8]) {
    const { events, peak } = await trace(limit);
    assert.equal(peak, Math.min(limit, 3));
    assert.equal(events.length, order.length * 2);
    for (const [id, deps] of Object.entries(graph))
      for (const dep of deps)
        assert.ok(events.indexOf("end " + dep) < events.indexOf("start " + id));
  }
});

test("a rejection stops new work after running work ends", async () => {
  const finished: string[] = [];
  await assert.rejects(
    schedule(
      order,
      (id) => graph[id]!,
      2,
      async (id) => {
        if (id === "cache") throw new Error("unexpected");
        await delay(30);
        finished.push(id);
      },
    ),
    /unexpected/,
  );
  assert.deepEqual(finished, ["db"]);
});

test("an order that is not topological is reported", async () => {
  await assert.rejects(
    schedule(
      ["a"],
      () => ["missing"],
      2,
      async () => {},
    ),
    /scheduler-order-invalid/,
  );
});

test("a serial queue never overlaps and survives failures", async () => {
  const queue = serialQueue();
  const events: string[] = [];
  const task = (name: string, fail = false) =>
    queue(async () => {
      events.push("start " + name);
      await delay(10);
      events.push("end " + name);
      if (fail) throw new Error(name);
      return name;
    });
  const results = await Promise.allSettled([task("a", true), task("b")]);
  assert.deepEqual(events, ["start a", "end a", "start b", "end b"]);
  assert.equal(results[0]!.status, "rejected");
  assert.deepEqual(results[1], { status: "fulfilled", value: "b" });
});
