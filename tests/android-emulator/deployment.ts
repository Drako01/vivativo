import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  adbCommand,
  type DeviceIdentity,
} from "../../packages/adapter-android/src/adb";
import { deployApk } from "../../packages/adapter-android/src/deploy";
import { readAppLogcat } from "../../packages/adapter-android/src/logcat";
import { followAppLogcat } from "../../packages/adapter-android/src/logcat-stream";
import { androidDoctor } from "../../packages/adapter-android/src/doctor";
import { buildTestApk, createKeystore, TEST_APPLICATION } from "./test-apk";

/** Real install, launch, log capture, rejections and crash detection. */
export async function checkDeployment(
  sdk: { sdk: string; adb: string },
  jdk: { home: string },
  identity: DeviceIdentity,
  signal: AbortSignal,
) {
  const root = await mkdtemp(join(tmpdir(), "vivativo-apk-"));
  try {
    const tools = { sdk: sdk.sdk, jdk: jdk.home };
    const first = await createKeystore(jdk.home, join(root, "first.keystore"));
    const other = await createKeystore(jdk.home, join(root, "other.keystore"));
    const crashLines: string[] = [];
    const deploy = (metadata: string) =>
      deployApk(root, sdk.adb, identity, metadata, signal, undefined, (line) =>
        crashLines.push(line),
      );

    const result = await deploy(
      await buildTestApk(tools, root, { versionCode: 2, keystore: first }),
    );
    assert.equal(result.foregroundVerified, true);
    console.log("ok deploy: installed, launched and in the foreground");

    const logs = await readAppLogcat(
      sdk.adb,
      identity,
      TEST_APPLICATION,
      signal,
    );
    assert.ok(logs.some((line) => line.includes("started version 2")));
    console.log("ok logcat: application lines captured");

    const followed: string[] = [];
    const following = followAppLogcat(
      sdk.adb,
      identity,
      TEST_APPLICATION,
      signal,
      (line) => followed.push(line),
      60000,
      500,
    );
    await delay(4000);
    await adbCommand(
      sdk.adb,
      ["-s", identity.serial, "shell", "am", "force-stop", TEST_APPLICATION],
      signal,
    );
    assert.equal(await following, "app-exited");
    assert.ok(followed.some((line) => line.includes("started version 2")));
    console.log("ok logcat: live stream ends when the process exits");

    const report = await androidDoctor(
      process.cwd(),
      { runTools: true },
      signal,
    );
    assert.deepEqual(
      report.filter((check) => check.status !== "ok"),
      [],
    );
    console.log("ok doctor: every check passes on this machine");

    await assert.rejects(
      deploy(
        await buildTestApk(tools, root, { versionCode: 1, keystore: first }),
      ),
      /apk-install-downgrade/,
    );
    console.log("ok install rejection: downgrade classified");
    await assert.rejects(
      deploy(
        await buildTestApk(tools, root, { versionCode: 3, keystore: other }),
      ),
      /apk-install-signature-mismatch/,
    );
    console.log("ok install rejection: signature classified");

    await assert.rejects(
      deploy(
        await buildTestApk(tools, root, {
          versionCode: 4,
          keystore: first,
          crash: true,
        }),
      ),
      /android-app-crashed/,
    );
    const trace = crashLines.join("\n");
    assert.match(trace, /IllegalStateException: probe crash/);
    assert.ok(!trace.includes("hunter2"), "crash trace was not redacted");
    console.log("ok crash: detected with a redacted stack trace");
  } finally {
    await adbCommand(
      sdk.adb,
      ["-s", identity.serial, "shell", "am", "force-stop", TEST_APPLICATION],
      AbortSignal.timeout(10000),
    ).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}
