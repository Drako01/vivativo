import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../packages/scanner/src/scan";
import { proposeManifest } from "../packages/scanner/src/proposal";
import { parseManifest } from "../packages/contracts/src/manifest";

test("workspace lockfile identifies nested Next.js project", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-scanner-"));
  try {
    await mkdir(join(root, "web"));
    await writeFile(join(root, "pnpm-lock.yaml"), "");
    await writeFile(
      join(root, "web", "package.json"),
      JSON.stringify({
        dependencies: { next: "16.0.0" },
        scripts: { dev: "next dev", build: "next build" },
      }),
    );
    const found = await scan(root);
    const project = found.find((entry) => entry.kind === "nextjs");
    assert.equal(project?.packageManager, "pnpm");
    const manifest = parseManifest(proposeManifest("fixture", found));
    assert.deepEqual(manifest.services["service-1"]?.exec, {
      file: "pnpm",
      args: ["run", "dev"],
    });
    assert.equal(manifest.services["service-1"]?.cwd, "web");
    assert.equal(manifest.services["service-1"]?.watch?.strategy, "native-hmr");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("conflicting lockfiles prevent automatic command proposals", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-scanner-"));
  try {
    await writeFile(join(root, "pnpm-lock.yaml"), "");
    await writeFile(join(root, "package-lock.json"), "");
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ scripts: { dev: "node server.js" } }),
    );
    const found = await scan(root);
    const project = found.find((entry) => entry.kind === "node");
    assert.equal(project?.confidence, "medium");
    assert.equal(project?.packageManager, undefined);
    assert.throws(() => proposeManifest("fixture", found), /no-unambiguous/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("declared package manager works without lockfile", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-scanner-"));
  try {
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({
        packageManager: "yarn@4.0.0",
        scripts: { dev: "node server.js" },
      }),
    );
    const found = await scan(root);
    const manifest = parseManifest(proposeManifest("fixture", found));
    assert.equal(manifest.services["service-1"]?.exec?.file, "yarn");
    assert.equal(manifest.services["service-1"]?.health, undefined);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
