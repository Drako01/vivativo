import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installedSystemImages } from "../packages/adapter-android/src/installed-images";
import { selectImages } from "../packages/adapter-android/src/images";

async function image(
  root: string,
  api: number | string,
  tag: string,
  abi: string,
  payload = true,
) {
  const path = join(root, "system-images", "android-" + api, tag, abi);
  await mkdir(path, { recursive: true });
  await writeFile(
    join(path, "source.properties"),
    [
      "AndroidVersion.ApiLevel=" + api,
      "SystemImage.TagId=" + tag,
      "SystemImage.Abi=" + abi,
      "Pkg.Revision=2",
    ].join("\n"),
  );
  if (payload) await writeFile(join(path, "system.img"), "fixture");
  return path;
}

test("inventory excludes incomplete or inconsistent images", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-images-"));
  try {
    await image(root, 35, "google_apis_playstore", "x86_64");
    await image(root, 34, "default", "arm64-v8a");
    await image(root, 36, "google_apis", "x86_64", false);
    const wrong = await image(root, 37, "google_apis", "x86_64");
    await writeFile(join(wrong, "source.properties"), "Pkg.Revision=2");
    await image(root, 33, "unsupported", "x86_64");
    const signal = new AbortController().signal;
    const items = await installedSystemImages(root, signal);
    assert.deepEqual(
      items.map((item) => [item.api, item.revision]),
      [
        [35, "2"],
        [34, "2"],
      ],
    );
    assert.equal(selectImages(items, 34, "x86_64", true).length, 1);
    assert.equal(selectImages(items, 36, "x86_64").length, 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("empty SDK and cancelled discovery", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-images-"));
  try {
    assert.deepEqual(
      await installedSystemImages(root, new AbortController().signal),
      [],
    );
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(installedSystemImages(root, controller.signal), {
      name: "AbortError",
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test(
  "inventory never follows linked image directories",
  { skip: process.platform === "win32" },
  async () => {
    const root = await mkdtemp(join(tmpdir(), "vivativo-images-"));
    try {
      const sdk = join(root, "sdk");
      const other = join(root, "other");
      await mkdir(join(sdk, "system-images"), { recursive: true });
      await image(other, 35, "google_apis", "x86_64");
      await symlink(
        join(other, "system-images", "android-35"),
        join(sdk, "system-images", "android-35"),
      );
      assert.deepEqual(
        await installedSystemImages(sdk, new AbortController().signal),
        [],
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
);

test("minor SDK releases such as 37.0 are recognised", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-images-"));
  try {
    await image(root, "37.0", "google_apis_playstore", "x86_64");
    const [found] = await installedSystemImages(
      root,
      new AbortController().signal,
    );
    assert.equal(found?.api, 37);
    assert.equal(
      found?.packageId,
      "system-images;android-37.0;google_apis_playstore;x86_64",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
