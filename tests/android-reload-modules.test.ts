import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseReloadModules,
  reviewReloadModules,
} from "../packages/adapter-android/src/reload-modules";
import { androidImpact } from "../packages/adapter-android/src/incremental-reload";

test("dependency module paths are explicit, bounded and normalized", () => {
  assert.deepEqual(parseReloadModules("core/ui, feature/login"), [
    "core/ui",
    "feature/login",
  ]);
  assert.deepEqual(parseReloadModules(" "), []);
  for (const value of ["../other", "a,a", "a,,b", "/root", "C:/app", "a\\b"]) {
    assert.throws(() => parseReloadModules(value), /list-invalid/);
  }
});

test("Android changes impact reviewed dependencies only", () => {
  const sources = ["android/core/ui"];
  assert.equal(
    androidImpact("android/core/ui/src/main/Screen.kt", "android/app", sources),
    "source",
  );
  assert.equal(
    androidImpact(
      "android/core/ui2/src/main/Screen.kt",
      "android/app",
      sources,
    ),
    "ignore",
  );
  assert.equal(
    androidImpact("android/core/ui/build.gradle.kts", "android/app", sources),
    "review",
  );
});

test("dependency review fingerprints build metadata and rejects missing modules", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-modules-"));
  try {
    await mkdir(join(root, "android/core/ui/src"), { recursive: true });
    const build = join(root, "android/core/ui/build.gradle.kts");
    await writeFile(build, "// initial");
    const review = () =>
      reviewReloadModules(root, "android", "app", ["core/ui"]);
    const first = await review();
    assert.deepEqual(first.sources, ["android/core/ui"]);
    assert.deepEqual(await review(), first);
    await writeFile(build, "// changed");
    assert.notEqual((await review()).digest, first.digest);
    await assert.rejects(reviewReloadModules(root, "android", "app", ["app"]));
    await assert.rejects(
      reviewReloadModules(root, "android", "app", ["missing"]),
    );
    await mkdir(join(root, "android/core/coverage/src"), { recursive: true });
    await writeFile(join(root, "android/core/coverage/build.gradle"), "//");
    await assert.rejects(
      reviewReloadModules(root, "android", "app", ["core/coverage"]),
      /reload-module-never-watched/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
