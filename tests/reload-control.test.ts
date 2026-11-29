import { test } from "node:test";
import assert from "node:assert/strict";
import { ReloadControl } from "../packages/core/src/reload-control";
import { serviceImpact } from "../packages/core/src/reload";
import { parseManifest } from "../packages/contracts/src/manifest";
import { keepsPreviousApplication } from "../packages/adapter-android/src/incremental-reload";

test("changes held during a pause are returned once on resume", () => {
  const control = new ReloadControl();
  assert.equal(control.accept("api", "a.go"), true);
  control.pause("api");
  assert.equal(control.accept("api", "a.go"), false);
  assert.equal(control.accept("api", "a.go"), false);
  assert.equal(control.accept("api", "b.go"), false);
  assert.equal(control.accept("web", "c.ts"), true);
  assert.equal(control.metrics("api").held, 2);
  assert.deepEqual(control.resume("api"), ["a.go", "b.go"]);
  assert.deepEqual(control.resume("api"), []);
  assert.equal(control.metrics("api").paused, false);
});

test("reload times and failures are measured per service", async () => {
  let time = 0;
  const control = new ReloadControl(() => time);
  const took = (ms: number, ok: boolean) =>
    control.measure("api", async () => {
      time += ms;
      return ok;
    });
  await took(100, true);
  await took(301, true);
  await took(50, false);
  await assert.rejects(
    control.measure("api", async () => {
      throw new Error("process-exit");
    }),
  );
  assert.deepEqual(control.metrics("api"), {
    paused: false,
    held: 0,
    reloads: 2,
    failures: 2,
    lastMs: 301,
    averageMs: 201,
  });
});

test("a user interface change never restarts databases or Android", () => {
  const manifest = parseManifest(`
version: 1
workspace: { name: impact, defaultProfile: dev }
profiles: { dev: { services: [web, api, db, app] } }
services:
  web:
    adapter: node
    cwd: web
    exec: { file: node, args: [server.js] }
    watch: { strategy: native-hmr, include: ["src/**"] }
  api:
    adapter: command
    exec: { file: node, args: [api.js] }
    watch: { strategy: restart, include: ["api/**"] }
  db:
    adapter: database
    databaseEngine: postgresql
    mode: attach
    health: { type: tcp, port: 5432 }
  app:
    adapter: android-native
    watch: { strategy: incremental-redeploy, include: ["app/src/**"] }
`);
  const impact = (id: string, path: string) =>
    serviceImpact(manifest.services[id]!, path);
  assert.equal(impact("web", "src/page.tsx"), "hmr");
  assert.equal(impact("api", "src/page.tsx"), "ignore");
  assert.equal(impact("db", "src/page.tsx"), "ignore");
  assert.equal(impact("app", "src/page.tsx"), "ignore");
  assert.equal(impact("api", "api/handler.js"), "restart");
  assert.equal(impact("api", "api/dist/out.js"), "ignore");
});

test("only a failed build lets Android reload keep watching", () => {
  assert.equal(
    keepsPreviousApplication(new Error("gradle-build-failed")),
    true,
  );
  for (const code of ["apk-install-failed", "reload-plan-changed"])
    assert.equal(keepsPreviousApplication(new Error(code)), false);
});
