import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyWindowsHelper } from "../packages/runtime/src/windows-helper";

test("installed helper requires the embedded digest and fixed path", async () => {
  const extensionRoot = await mkdtemp(join(tmpdir(), "vivativo-helper-"));
  const path = join(extensionRoot, "dist", "vivativo-job-runner.exe");
  const bytes = Buffer.from("MZ fixture");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  try {
    await mkdir(join(extensionRoot, "dist"));
    await assert.rejects(verifyWindowsHelper({ extensionRoot, sha256 }));
    await writeFile(path, bytes);
    assert.equal(
      await verifyWindowsHelper({ extensionRoot, sha256 }),
      await realpath(path),
    );
    await assert.rejects(
      verifyWindowsHelper({ extensionRoot, sha256: "" }),
      /windows-job-helper-unavailable/,
    );
    await writeFile(path, "MZ altered");
    await assert.rejects(
      verifyWindowsHelper({ extensionRoot, sha256 }),
      /windows-job-helper-integrity/,
    );
  } finally {
    await rm(extensionRoot, { recursive: true, force: true });
  }
});
