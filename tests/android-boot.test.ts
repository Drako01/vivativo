import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { OwnedProcess } from "../packages/runtime/src/process";
import {
  assertBootTarget,
  awaitManagedBoot,
  emulatorPorts,
  waitForEmulator,
} from "../packages/adapter-android/src/boot";

test("emulator console and ADB ports are an even pair", () => {
  assert.deepEqual(emulatorPorts(5554), [5554, 5555]);
  assert.throws(() => emulatorPorts(5555), /invalid-emulator-console-port/);
  assert.throws(() => emulatorPorts(5684), /invalid-emulator-console-port/);
});

test("boot refuses occupied ports and devices", async () => {
  const identity = { serial: "emulator-5554", avd: "Pixel_7" };
  const free = async () => false;
  await assert.rejects(
    assertBootTarget("Pixel_7", 5554, ["Pixel_7"], [], async () => true),
    /emulator-port-conflict/,
  );
  await assert.rejects(
    assertBootTarget(
      "Pixel_7",
      5554,
      ["Pixel_7"],
      [{ ...identity, state: "offline", virtual: true }],
      free,
    ),
    /avd-or-serial-already-active/,
  );
  assert.deepEqual(
    await assertBootTarget("Pixel_7", 5554, ["Pixel_7"], [], free),
    identity,
  );
});

test("boot rejects uninstalled names and injected options", async () => {
  const free = async () => false;
  await assert.rejects(
    assertBootTarget("--wipe-data", 5554, [], [], free),
    /invalid-avd-name/,
  );
  await assert.rejects(
    assertBootTarget("missing", 5554, [], [], free),
    /avd-not-installed/,
  );
});

test("boot identifies the selected online emulator", async () => {
  const identity = { serial: "emulator-5554", avd: "Pixel_7" };
  const signal = new AbortController().signal;
  const other = { ...identity, avd: "Other" };
  await assert.rejects(
    waitForEmulator(
      identity,
      async () => [{ ...other, state: "device", virtual: true }],
      () => false,
      signal,
    ),
    /emulator-identity-conflict/,
  );
  await waitForEmulator(
    identity,
    async () => [{ ...identity, state: "device", virtual: true }],
    () => false,
    signal,
  );
  await assert.rejects(
    waitForEmulator(
      identity,
      async () => [],
      () => true,
      signal,
    ),
    /emulator-exited-before-boot/,
  );
});

function ownedFixture() {
  const child = spawn(process.execPath, ["-e", "process.exit(0)"]);
  let finish!: (code: number) => void;
  let stops = 0;
  const owned: OwnedProcess = {
    child,
    exit: new Promise((resolve) => {
      finish = resolve;
    }),
    stop: async () => {
      stops++;
      finish(130);
    },
  };
  return { owned, finish, stops: () => stops };
}

test("managed boot does not stop a healthy emulator at startup completion", async () => {
  const fixture = ownedFixture();
  const signal = new AbortController().signal;
  await awaitManagedBoot(fixture.owned, async () => {}, signal);
  assert.equal(fixture.stops(), 0);
  fixture.finish(0);
});

test("managed boot stops only its owned process after a failed readiness check", async () => {
  const fixture = ownedFixture();
  await assert.rejects(
    awaitManagedBoot(
      fixture.owned,
      async () => {
        throw new Error("boot-failed");
      },
      new AbortController().signal,
    ),
    /boot-failed/,
  );
  assert.equal(fixture.stops(), 1);
});

test("managed boot reports early owned process exit", async () => {
  const fixture = ownedFixture();
  const pending = awaitManagedBoot(
    fixture.owned,
    () => new Promise<void>(() => {}),
    new AbortController().signal,
  );
  fixture.finish(1);
  await assert.rejects(pending, /emulator-exited-before-boot/);
  assert.equal(fixture.stops(), 1);
});
