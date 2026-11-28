import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { startProcess } from "../../packages/runtime/src/process";
import { waitHealthy } from "../../packages/runtime/src/health";
import { scan } from "../../packages/scanner/src/scan";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("HTTP readiness", async () => {
  const server = createServer((_, res) => {
    res.end("ok");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    await waitHealthy(
      { type: "http", url: "http://127.0.0.1:" + address.port, status: 200 },
      2000,
      new AbortController().signal,
    );
  } finally {
    await new Promise<void>((r, j) => server.close((e) => (e ? j(e) : r())));
  }
});
test("spawn and cancel owned child", async () => {
  const abort = new AbortController();
  const child = await startProcess(
    process.execPath,
    ["-e", "setInterval(()=>{},1000)"],
    process.cwd(),
    abort.signal,
    () => {},
  );
  try {
    assert.ok(child.child.pid);
    abort.abort();
    await child.exit;
  } finally {
    await child.stop();
  }
});
test("scanner ignores cache", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-"));
  try {
    await mkdir(join(root, "node_modules"));
    await writeFile(join(root, "node_modules", "go.mod"), "");
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({
        dependencies: { next: "*" },
        scripts: { dev: "next dev" },
      }),
    );
    const found = await scan(root);
    assert.deepEqual(
      found.map((x) => x.kind),
      ["nextjs"],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
