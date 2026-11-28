import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalogApks } from "../packages/adapter-android/src/catalog";
import { resolveApk } from "../packages/adapter-android/src/metadata";

test("catalog finds Gradle module and flavor APK metadata", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-catalog-"));
  try {
    const folder = join(root, "mobile", "build", "outputs", "apk", "debug");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, "demo.apk"), "fixture");
    const data = {
      applicationId: "com.example.demo",
      variantName: "freeDebug",
      elements: [{ outputFile: "demo.apk", filters: [] }],
    };
    await writeFile(join(folder, "output-metadata.json"), JSON.stringify(data));
    const found = await catalogApks(root, new AbortController().signal);
    assert.equal(found.length, 1);
    assert.equal(found[0]?.variant, "freeDebug");
    assert.equal(found[0]?.applicationId, "com.example.demo");
    await writeFile(
      join(folder, "output-metadata.json"),
      JSON.stringify({
        ...data,
        elements: [{ outputFile: "demo.apk", filters: [{}] }],
      }),
    );
    assert.deepEqual(
      await catalogApks(root, new AbortController().signal),
      [],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("APK metadata rejects output paths outside its directory", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-catalog-"));
  try {
    await mkdir(join(root, "module"));
    await writeFile(join(root, "demo.apk"), "fixture");
    await writeFile(
      join(root, "module", "output-metadata.json"),
      JSON.stringify({
        applicationId: "com.example.demo",
        variantName: "debug",
        elements: [{ outputFile: "../demo.apk", filters: [] }],
      }),
    );
    await assert.rejects(
      resolveApk(root, join("module", "output-metadata.json")),
      /invalid-apk-output-name/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
