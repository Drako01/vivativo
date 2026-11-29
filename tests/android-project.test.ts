import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  androidModule,
  assembleTask,
} from "../packages/scanner/src/android-project";
import { scan } from "../packages/scanner/src/scan";
import {
  serviceKey,
  workspaceIdentities,
} from "../packages/scanner/src/workspaces";

const kotlin = `
plugins { alias(libs.plugins.android.application) }
android {
  namespace = "com.example"
  defaultConfig { applicationId = "com.example.app" }
  buildTypes {
    release { isMinifyEnabled = true }
    create("staging") { initWith(getByName("debug")) }
  }
  // productFlavors { commented { } }
  productFlavors {
    create("free") { dimension = "tier" }
    create("paid") { signingConfig { } }
  }
}`;
const groovy = `
apply plugin: 'com.android.application'
android {
  defaultConfig { applicationId "com.example.groovy" }
  buildTypes { qa { debuggable true } }
}`;

test("application modules list candidate variants in both dialects", () => {
  assert.deepEqual(androidModule(kotlin), {
    applicationId: "com.example.app",
    variants: [
      "freeDebug",
      "freeRelease",
      "freeStaging",
      "paidDebug",
      "paidRelease",
      "paidStaging",
    ],
  });
  assert.deepEqual(androidModule(groovy), {
    applicationId: "com.example.groovy",
    variants: ["debug", "release", "qa"],
  });
});

test("libraries and plugin declarations are not applications", () => {
  for (const script of [
    'plugins { id("com.android.library") }',
    'plugins { id("com.android.application") version "8.1" apply false }',
    "// com.android.application",
  ])
    assert.equal(androidModule(script), undefined, script);
});

test("several flavor dimensions are not guessed", () => {
  const script = kotlin.replace(
    "android {",
    'android {\n  flavorDimensions += listOf("tier", "api")',
  );
  assert.deepEqual(androidModule(script)?.variants, [
    "debug",
    "release",
    "staging",
  ]);
});

test("assemble tasks follow the module path", () => {
  assert.equal(assembleTask("app", "debug"), ":app:assembleDebug");
  assert.equal(
    assembleTask("apps\\mobile", "freeDebug"),
    ":apps:mobile:assembleFreeDebug",
  );
  assert.equal(assembleTask(".", "debug"), ":assembleDebug");
});

test("the scanner reports application modules with their evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-android-scan-"));
  try {
    await mkdir(join(root, "android", "app"), { recursive: true });
    await writeFile(join(root, "android", "app", "build.gradle.kts"), kotlin);
    // A copy of the project in a Git worktree is not another application.
    await mkdir(join(root, ".worktrees", "copy"), { recursive: true });
    await writeFile(join(root, ".worktrees", "copy", "build.gradle"), groovy);
    const found = (await scan(root)).filter((d) => d.kind === "android-app");
    assert.equal(found.length, 1);
    assert.equal(found[0]!.confidence, "medium");
    assert.match(found[0]!.detail, /com\.example\.app.*freeDebug/);
    assert.equal(found[0]!.androidVariants?.length, 6);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("equal folder and service names stay distinct across roots", () => {
  const roots = workspaceIdentities(["/one/app", "/two/app", "/two/web"]);
  assert.notEqual(roots[0]!.id, roots[1]!.id);
  assert.match(roots[0]!.label, /^app \([0-9a-f]{4}\)$/);
  assert.equal(roots[2]!.label, "web");
  const keys = roots.map((root) => serviceKey(root, "api"));
  assert.equal(new Set(keys).size, 3);
  assert.equal(workspaceIdentities(["/one/app"])[0]!.id, roots[0]!.id);
});
