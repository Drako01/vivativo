import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const workflow = async (name: string) =>
  (await readFile(`.github/workflows/${name}`, "utf8")).replaceAll(
    "\r\n",
    "\n",
  );

test("publishing starts only from main, and by hand only with confirmation", async () => {
  const publish = await workflow("publish.yml");
  const triggers = publish.slice(
    publish.indexOf("\non:\n"),
    publish.indexOf("\npermissions:"),
  );
  assert.deepEqual(
    [...triggers.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1]),
    ["push", "workflow_dispatch"],
  );
  assert.match(triggers, /push:\n {4}branches: \[main\]\n/);
  assert.match(publish, /"\$CONFIRMATION" = PUBLISH_VIVATIVO/);
  assert.match(publish, /"\$REF" = refs\/heads\/main/);
  assert.match(publish, /\.merged_at != null and \.base\.ref == "main"/);
  assert.match(publish, /\npermissions: \{\}\n/);
  // No stored tokens, and third-party actions are pinned to a commit.
  assert.doesNotMatch(publish, /secrets\./);
  for (const [, action] of publish.matchAll(/uses: (\S+)/g))
    assert.match(action!, /@[a-f0-9]{40}$/);
});

test("nothing is built or published without a release plan", async () => {
  const publish = await workflow("publish.yml");
  const job = (name: string) =>
    publish.slice(publish.indexOf(`\n  ${name}:\n`) + 1).split("\n\n")[0]!;
  for (const name of ["databases", "package"])
    assert.match(job(name), /if: needs\.authorize\.outputs\.publish == 'true'/);
  // The stores wait for both, so a skipped plan skips them too.
  for (const name of ["marketplace", "open-vsx"]) {
    assert.match(job(name), /needs: \[authorize, databases, package\]/);
    assert.doesNotMatch(job(name), /always\(\)|cancelled\(\)/);
  }
});

test("a merge publishes only when it changes the version", async () => {
  const { releasePlan } = await import("../scripts/release-plan.mjs");
  const push = { event: "push", version: "0.1.0", previous: "0.1.0" };
  assert.equal(releasePlan(push).publish, false);
  assert.deepEqual(releasePlan({ ...push, version: "0.1.1" }), {
    publish: true,
    version: "0.1.1",
  });
  assert.deepEqual(
    releasePlan({ ...push, event: "workflow_dispatch", requested: "0.1.0" }),
    { publish: true, version: "0.1.0" },
  );
});

test("no other workflow publishes anything", async () => {
  for (const name of await readdir(".github/workflows"))
    if (name !== "publish.yml")
      assert.doesNotMatch(
        await workflow(name),
        /vsce publish|ovsx|open-vsx-publish|gh release create/,
        name,
      );
});

test("only a prepared release passes the check", async () => {
  const { releaseProblems } = await import("../scripts/release-check.mjs");
  const ready = {
    requested: "1.0.0",
    manifest: { version: "1.0.0" },
    changelog: "# Changelog\n\n## 1.0.0 — 2027-01-01\n",
  };
  assert.deepEqual(releaseProblems(ready), []);
  for (const change of [
    { requested: "1.0" },
    { requested: undefined },
    { manifest: { version: "0.9.0" } },
    { manifest: { version: "1.0.0", private: true } },
    { changelog: "## 1.0.0 — Unreleased\n" },
    { changelog: "## 1.0.0-beta\n" },
  ])
    assert.ok(
      releaseProblems({ ...ready, ...change }).length,
      JSON.stringify(change),
    );
});

test("the version in the tree is a prepared release", async () => {
  // Publishing itself still needs the triggers guarded by the tests above.
  const { releaseProblems } = await import("../scripts/release-check.mjs");
  const manifest = JSON.parse(
    await readFile("packages/extension/package.json", "utf8"),
  );
  assert.deepEqual(
    releaseProblems({
      requested: manifest.version,
      manifest,
      changelog: await readFile("CHANGELOG.md", "utf8"),
    }),
    [],
  );
});

test("Open VSX publishing retries only what can succeed later", async () => {
  const { classify, publishWithRetry, publishEnvironment } = await import(
    "../scripts/open-vsx-publish.mjs"
  );
  assert.equal(classify("", 0), "published");
  assert.equal(classify("Invalid access token", 1), "fatal");
  assert.equal(classify("socket hang up", 1), "retry");
  let calls = 0;
  const run = async () => ({ code: ++calls < 3 ? 1 : 0, output: "timeout" });
  const quiet = { sleep: async () => {}, log: () => {} };
  assert.equal(await publishWithRetry({ run, ...quiet }), "published");
  assert.equal(calls, 3);
  await assert.rejects(
    publishWithRetry({
      run: async () => ({ code: 1, output: "forbidden" }),
      ...quiet,
    }),
    /after 1 attempt/,
  );
  assert.deepEqual(
    publishEnvironment({ OVSX_PAT: "a", OVSX_TOKEN: "b", PATH: "c" }),
    { PATH: "c" },
  );
});
