import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  projectDependencies,
  suggestReloadModules,
} from "../packages/adapter-android/src/module-discovery";

test("main-source project references are read from both Gradle dialects", () => {
  assert.deepEqual(
    projectDependencies(
      [
        'implementation(project(":core:ui"))',
        "api project(':feature-login')",
        'debugImplementation(project(path = ":tools"))',
        'implementation(project(path: ":legacy"))',
        '// implementation(project(":commented"))',
        '/* implementation(project(":block")) */',
        'testImplementation(project(":test-utils"))',
        'androidTestImplementation(project(":ui-tests"))',
        'maven { url = uri("https://example.test/repo") }',
        'implementation("org.example:library:1.0")',
      ].join("\n"),
    ),
    ["core/ui", "feature-login", "legacy", "tools"],
  );
});

test("suggestions follow dependencies once and skip unusable modules", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-gradle-"));
  try {
    const module = async (path: string, script: string, source = true) => {
      const folder = join(root, "android", path);
      await mkdir(source ? join(folder, "src") : folder, { recursive: true });
      await writeFile(join(folder, "build.gradle.kts"), script);
    };
    await module(
      "app",
      'implementation(project(":core:ui"))\nimplementation(project(":bom"))\nimplementation(project(":missing"))',
    );
    await module(
      "core/ui",
      'api(project(":core:model"))\nimplementation(project(":app"))',
    );
    await module("core/model", 'implementation(project(":core:ui"))');
    await module("bom", "", false);
    await module("unused", "");
    assert.deepEqual(await suggestReloadModules(root, "android", "app"), [
      "core/model",
      "core/ui",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
