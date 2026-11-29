import { test } from "node:test";
import assert from "node:assert/strict";
import { serviceSchema } from "../packages/contracts/src/manifest";
import {
  classify,
  ReloadCoordinator,
  serviceImpact,
} from "../packages/core/src/reload";
import {
  androidImpact,
  reloadVariant,
  runAndroidReload,
  type AndroidReloadPlan,
  type ReloadOps,
} from "../packages/adapter-android/src/incremental-reload";

test("configuration review cannot be bypassed by exclusions", () => {
  for (const path of [
    ".env.local",
    "app/build.gradle.kts",
    "gradle/wrapper/gradle-wrapper.jar",
    "db/migrate.sql",
    "go.mod",
  ])
    assert.equal(classify(path, ["**/*"], ["**/*"]), "review");
  assert.equal(classify("app/build/generated/Foo.kt", ["**/*"], []), "ignore");
  assert.equal(classify("../outside.kt", ["**/*"], []), "ignore");
});

test("service impact delegates HMR without restarting attached resources", () => {
  const spec = serviceSchema.parse({
    adapter: "nextjs",
    exec: { file: "pnpm", args: ["dev"] },
    watch: { strategy: "native-hmr", include: ["**/*"] },
  });
  assert.equal(serviceImpact(spec, "src/page.tsx"), "hmr");
  assert.equal(
    serviceImpact(
      {
        ...spec,
        mode: "attach",
        watch: { ...spec.watch!, strategy: "restart" },
      },
      "src/page.tsx",
    ),
    "review",
  );
  assert.equal(
    serviceImpact({ ...spec, adapter: "database" }, "src/page.tsx"),
    "ignore",
  );
});

test("Android watcher targets one module and excludes generated files", () => {
  assert.deepEqual(reloadVariant(":app:assembleFreeDebug"), {
    module: "app",
    variant: "freeDebug",
  });
  assert.throws(() => reloadVariant(":app:assembleRelease"), /debug-task/);
  assert.equal(
    androidImpact("android/app/src/main/Main.kt", "android/app"),
    "source",
  );
  assert.equal(
    androidImpact("android/lib/src/main/Lib.kt", "android/app"),
    "ignore",
  );
  assert.equal(
    androidImpact("android/app/build/Foo.kt", "android/app"),
    "ignore",
  );
  assert.equal(androidImpact("android/build.gradle", "android/app"), "review");
});

test("coordinator serializes distinct targets and retains new changes", async () => {
  const calls: string[] = [];
  let release!: () => void;
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queue = new ReloadCoordinator(
    async (id, paths) => {
      calls.push(id + ":" + paths.join(","));
      if (calls.length === 1) {
        entered();
        await gate;
      }
    },
    () => assert.fail("unexpected reload error"),
    1,
  );
  queue.push("api", "a");
  queue.push("web", "b");
  await started;
  queue.push("api", "c");
  release();
  await queue.drain();
  await queue.drain();
  queue.dispose();
  assert.deepEqual(calls, ["api:a", "web:b", "api:c"]);
});

test("failed build prevents install and launch", async () => {
  const plan = {
    project: "android",
    task: ":app:assembleDebug",
    metadataPath: "android/app/build/outputs/apk/debug/output-metadata.json",
    gradle: { digest: "approved" },
    artifact: {
      applicationId: "com.example.app",
      variant: "debug",
      apk: "app.apk",
    },
  } as AndroidReloadPlan;
  let deployed = false;
  const ops: ReloadOps = {
    prepare: async () => plan,
    build: async () => {
      throw new Error("gradle-build-failed");
    },
    verify: async () => {},
    deploy: async () => {
      deployed = true;
      throw new Error("unexpected deploy");
    },
  };
  await assert.rejects(
    runAndroidReload(
      ".",
      "adb",
      { serial: "emulator-5554", avd: "Demo" },
      plan,
      new AbortController().signal,
      async () => {},
      () => {},
      ops,
    ),
    /gradle-build-failed/,
  );
  assert.equal(deployed, false);
});
