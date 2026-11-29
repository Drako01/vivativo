import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { describeError, PROBLEMS } from "../packages/contracts/src/errors";

async function sources(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory())
        return entry.name === "dist" ? [] : sources(path);
      return path.endsWith(".ts") ? [await readFile(path, "utf8")] : [];
    }),
  );
  return nested.flat();
}

test("every thrown literal code is catalogued", async () => {
  const missing = new Set<string>();
  for (const source of await sources("packages"))
    for (const match of source.matchAll(/new Error\(\s*["`]([^"`$]+)/g))
      if (describeError(new Error(match[1])).code === "unexpected-error")
        missing.add(match[1]!);
  assert.deepEqual([...missing], []);
});

test("codes appear once and every text is localized", async () => {
  const codes = PROBLEMS.flatMap((entry) => [...entry.codes]);
  assert.equal(new Set(codes).size, codes.length);
  for (const locale of ["es", "pt-br"]) {
    const bundle = JSON.parse(
      await readFile(
        `packages/extension/l10n/bundle.l10n.${locale}.json`,
        "utf8",
      ),
    );
    for (const entry of [...PROBLEMS, describeError("nothing")])
      for (const text of [entry.message, entry.action])
        assert.ok(bundle[text], `${locale}: ${text}`);
  }
});

test("descriptions never carry runtime values", () => {
  const secret = "postgres://user:hunter2@127.0.0.1/db";
  const unknown = describeError(new Error(secret));
  assert.equal(unknown.code, "unexpected-error");
  assert.ok(!JSON.stringify(unknown).includes("hunter2"));
  const suffixed = describeError(new Error("dependency-cycle: api"));
  assert.equal(suffixed.code, "dependency-cycle");
  assert.equal(suffixed.category, "configuration");
  assert.equal(
    describeError(new Error("video-framer-closed")).category,
    "stream",
  );
});
