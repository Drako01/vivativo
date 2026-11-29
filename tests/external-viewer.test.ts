import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  resolveViewer,
  viewerArguments,
} from "../packages/device-bridge/src/external-viewer";

test("only a scrcpy executable can be chosen as external viewer", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-viewer-"));
  try {
    const name = process.platform === "win32" ? "scrcpy.exe" : "scrcpy";
    await writeFile(join(root, name), "");
    await writeFile(join(root, "other.exe"), "");
    await mkdir(join(root, "folder", name), { recursive: true });
    assert.ok((await resolveViewer(join(root, name))).endsWith(name));
    for (const path of [
      name,
      join(root, "other.exe"),
      join(root, "folder", name),
    ])
      await assert.rejects(
        resolveViewer(path),
        /external-viewer-invalid/,
        path,
      );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("the external viewer targets one emulator without clipboard sync", () => {
  assert.deepEqual(viewerArguments({ avd: "Pixel", serial: "emulator-5554" }), [
    "--serial",
    "emulator-5554",
    "--no-clipboard-autosync",
    "--window-title",
    "Vivativo emulator-5554",
  ]);
  assert.throws(
    () => viewerArguments({ avd: "x", serial: "--record=a.mp4" }),
    /scrcpy-emulator-required/,
  );
});
