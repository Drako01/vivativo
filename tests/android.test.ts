import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSystemImages,
  selectImages,
} from "../packages/adapter-android/src/images";
import { mapTouch } from "../packages/device-bridge/src/coordinates";
import { resolveApk } from "../packages/adapter-android/src/metadata";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("Google Play image is eligible", () => {
  const images = parseSystemImages(
    "system-images;android-35;google_apis_playstore;x86_64 | 1 | Google Play\nsystem-images;android-33;default;x86_64 | 1 | AOSP",
  );
  assert.equal(selectImages(images, 34, "x86_64", true)[0]?.api, 35);
  assert.equal(selectImages(images, 36, "x86_64").length, 0);
});
test("letterbox coordinates", () => {
  assert.equal(
    mapTouch(
      { x: 5, y: 500 },
      { width: 1000, height: 1000 },
      { width: 400, height: 800 },
    ),
    undefined,
  );
  assert.deepEqual(
    mapTouch(
      { x: 500, y: 500 },
      { width: 1000, height: 1000 },
      { width: 400, height: 800 },
    ),
    { x: 200, y: 400 },
  );
  assert.equal(
    mapTouch(
      { x: NaN, y: 0 },
      { width: 100, height: 100 },
      { width: 100, height: 100 },
    ),
    undefined,
  );
});
test("resolve APK metadata and reject split output", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-apk-"));
  try {
    await writeFile(join(root, "demo.apk"), "fixture");
    const data = {
      applicationId: "com.example.demo",
      variantName: "debug",
      elements: [{ outputFile: "demo.apk", filters: [] }],
    };
    await writeFile(join(root, "output-metadata.json"), JSON.stringify(data));
    assert.equal(
      (await resolveApk(root, "output-metadata.json")).applicationId,
      "com.example.demo",
    );
    await writeFile(
      join(root, "output-metadata.json"),
      JSON.stringify({
        ...data,
        elements: [{ outputFile: "demo.apk", filters: [{}] }],
      }),
    );
    await assert.rejects(resolveApk(root, "output-metadata.json"), /split-apk/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
