import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";

async function files(root: string, folder = root): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(folder, entry.name);
      return entry.isDirectory()
        ? files(root, path)
        : [relative(root, path).split(sep).join("/")];
    }),
  );
  return nested.flat().sort();
}

// Text files may be checked out with CRLF on Windows.
const normalized = async (path: string) =>
  (await readFile(path)).toString("latin1").replaceAll("\r\n", "\n");

test("the committed website matches its sources", async () => {
  const { buildLanding } = await import("../site/build.mjs");
  const output = await mkdtemp(join(tmpdir(), "vivativo-landing-"));
  try {
    await buildLanding(output);
    const expected = await files(output);
    assert.deepEqual(
      await files("landing"),
      expected,
      "run pnpm build:landing",
    );
    for (const name of expected)
      assert.equal(
        await normalized(join("landing", name)),
        await normalized(join(output, name)),
        name + " is stale: run pnpm build:landing",
      );
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test("pages are self contained and their internal links resolve", async () => {
  const all = await files("landing");
  const pages = all.filter((name) => name.endsWith(".html"));
  assert.ok(pages.length >= 9);
  for (const name of pages) {
    const html = await readFile(join("landing", name), "utf8");
    assert.match(html, /<html lang="es-AR">/, name);
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, name + " needs one h1");
    assert.match(html, /name="description"/, name);
    // The Content Security Policy forbids inline code and third parties.
    assert.doesNotMatch(html, /\sstyle=|<style|\son[a-z]+="/, name);
    assert.doesNotMatch(
      html,
      /<(?:script|img)[^>]+src="https?:|rel="stylesheet"[^>]+href="https?:/,
      name,
    );
    const ids = new Set(
      [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]),
    );
    for (const match of html.matchAll(/(?:href|src)="(\/[^"]*|#[^"]*)"/g)) {
      const [address, anchor] = match[1]!.split("#") as [string, string?];
      const path = address.split("?")[0]!;
      if (!path) {
        assert.ok(ids.has(anchor!), `${name}: #${anchor}`);
        continue;
      }
      const target = path === "/" ? "index.html" : path.slice(1);
      assert.ok(all.includes(target), `${name}: ${path}`);
      if (anchor)
        assert.ok(
          (await readFile(join("landing", target), "utf8")).includes(
            `id="${anchor}"`,
          ),
          `${name}: ${match[1]}`,
        );
    }
  }
});

test("styles and script change address when their content changes", async () => {
  // A cached copy under the same address would style a new page with old rules.
  for (const asset of ["assets/css/styles.css", "assets/js/main.js"]) {
    const hash = createHash("sha256")
      .update(
        (await readFile(join("landing", asset), "utf8")).replaceAll(
          "\r\n",
          "\n",
        ),
      )
      .digest("hex")
      .slice(0, 10);
    for (const name of await files("landing"))
      if (name.endsWith(".html")) {
        const html = await readFile(join("landing", name), "utf8");
        assert.ok(html.includes(`"/${asset}?v=${hash}"`), `${name}: ${asset}`);
        assert.ok(!html.includes(`"/${asset}"`), `${name}: unversioned`);
      }
  }
});
