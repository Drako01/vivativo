import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../packages/scanner/src/scan";
import { publishedPort } from "../packages/scanner/src/database";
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

test("compose databases are proposed with only literal reachable ports", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-scanner-"));
  try {
    await mkdir(join(root, "infra"));
    await writeFile(
      join(root, "infra", "compose.yaml"),
      [
        "services:",
        "  pg:",
        "    image: postgres:17",
        '    ports: ["127.0.0.1:55432:5432"]',
        "  cache:",
        "    image: redis:7",
        '    ports: ["${REDIS_PORT}:6379"]',
      ].join("\n"),
    );
    const manifest = parseManifest(
      proposeManifest("fixture", await scan(root)),
    );
    assert.deepEqual(Object.keys(manifest.services).sort(), [
      "db-1",
      "db-1-container",
      "db-2-container",
    ]);
    assert.deepEqual(manifest.services["db-1-container"]?.compose, {
      file: "compose.yaml",
      service: "pg",
    });
    assert.equal(manifest.services["db-1-container"]?.cwd, "infra");
    assert.deepEqual(manifest.services["db-1"]?.health, {
      type: "tcp",
      host: "127.0.0.1",
      port: 55432,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("published ports must be unique, literal, TCP and loopback reachable", () => {
  assert.equal(publishedPort(["5433:5432"], 5432), 5433);
  assert.equal(publishedPort(["0.0.0.0:5433:5432/tcp"], 5432), 5433);
  assert.equal(
    publishedPort([{ target: 5432, published: "5434" }], 5432),
    5434,
  );
  for (const ports of [
    undefined,
    ["5432"],
    ["10.0.0.5:5433:5432"],
    ["5433:5432/udp"],
    ["5433:80"],
    ["70000:5432"],
    ["5433:5432", "5434:5432"],
    ["5000-5001:5432-5433"],
    [{ target: 5432, published: "${PORT}" }],
    [{ target: 5432, published: "5433", protocol: "udp" }],
  ])
    assert.equal(publishedPort(ports, 5432), undefined);
});
