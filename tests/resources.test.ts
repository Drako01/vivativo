import { test } from "node:test";
import assert from "node:assert/strict";
import { resourceMonitor } from "../packages/runtime/src/resources";
import { sessionPlan } from "../packages/device-bridge/src/session-plan";
import { serverLaunchArgs } from "../packages/device-bridge/src/server-session";

const gb = 1024 ** 3;

test("pressure follows free memory and CPU load", () => {
  const readings = [
    { total: 16 * gb, free: 8 * gb, cpu: { busy: 0, total: 0 } },
    { total: 16 * gb, free: 8 * gb, cpu: { busy: 25, total: 100 } },
    { total: 16 * gb, free: gb, cpu: { busy: 26, total: 200 } },
    { total: 64 * gb, free: 4 * gb, cpu: { busy: 27, total: 300 } },
    { total: 16 * gb, free: 8 * gb, cpu: { busy: 122, total: 400 } },
  ];
  const sample = resourceMonitor(() => readings.shift()!);
  assert.deepEqual(sample(), {
    totalMb: 16384,
    freeMb: 8192,
    cpuPercent: undefined,
    pressure: "normal",
  });
  assert.equal(sample().cpuPercent, 25);
  assert.equal(sample().pressure, "high");
  assert.equal(sample().pressure, "high", "below ten percent");
  assert.deepEqual(
    [sample()].map((s) => [s.cpuPercent, s.pressure]),
    [[95, "high"]],
  );
});

test("light video is a reviewed, canonical server plan", () => {
  const identity = { serial: "emulator-5554", avd: "Demo" };
  const light = sessionPlan(7, false, "light");
  const args = serverLaunchArgs(identity, light);
  for (const flag of ["max_size=800", "max_fps=20", "video_bit_rate=2000000"])
    assert.ok(args.includes(flag), flag);
  assert.ok(sessionPlan(7).serverArgs.includes("max_size=1280"));
  assert.throws(
    () => serverLaunchArgs(identity, { ...light, quality: "standard" }),
    /plan-invalid/,
  );
});
