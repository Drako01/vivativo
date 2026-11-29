import { test } from "node:test";
import assert from "node:assert/strict";
import { parseManifest } from "../packages/contracts/src/manifest";
import { formatMessage } from "../packages/extension/src/messages";
import { reportHtml } from "../packages/extension/src/report-html";
import {
  commandText,
  detailsReport,
  doctorReport,
  imagesReport,
  planReport,
  scanReport,
  type Translate,
} from "../packages/extension/src/reports";

const t: Translate = (message, ...args) => formatMessage({}, message, args);
const nonce = "d".repeat(32);

const manifest = parseManifest(`version: 1
workspace: { name: demo, defaultProfile: dev }
profiles: { dev: { services: [db, seed, api] } }
services:
  db:
    adapter: docker-compose
    compose: { file: compose.yaml, service: postgres }
  seed:
    kind: job
    migration: true
    adapter: command
    exec: { file: node, args: [./seed.cjs] }
  api:
    adapter: command
    cwd: server
    exec: { file: node, args: ["./api.cjs", "--name", "two words", "", "--token=abcdef123456"] }
    dependsOn: [{ service: db, condition: started }]
    health: { type: command, exec: { file: node, args: [./ready.cjs] } }
    url: http://127.0.0.1:3000/
  cache:
    adapter: command
    exec: { file: node, args: [] }
    health: { all: [{ type: tcp, port: 6379 }, { type: http, url: "http://127.0.0.1:3001/ok" }] }
  unused:
    adapter: command
    exec: { file: never, args: [] }
`);

const plan = planReport(t, {
  root: "C:/work/demo",
  profile: "dev",
  order: ["db", "seed", "api"],
  services: manifest.services,
  windowsExecutables: new Map([
    [
      "api",
      {
        path: "C:/node/node.exe",
        size: 1,
        modified: 1,
        script: { path: "C:/node/tool.js", size: 1, modified: 1 },
      },
    ],
  ]),
});

test("each argument of a command stays distinct and secrets are hidden", () => {
  assert.equal(
    commandText({ file: "node", args: ["./a.js", "two words", "", "a&&b"] }),
    'node ./a.js "two words" "" "a&&b"',
  );
  assert.ok(
    !commandText({ file: "x", args: ["--token=abcdef123456"] }).includes(
      "abcdef123456",
    ),
  );
});

test("the plan shows everything that will run, and only that", () => {
  const [db, seed, api] = plan.sections[0]!.items;
  assert.deepEqual(
    plan.sections[0]!.items.map((item) => item.title),
    ["1. db", "2. seed", "3. api"],
  );
  assert.match(db!.lines!.join(" "), /postgres service of compose\.yaml/);
  assert.equal(seed!.badge, "Changes data");
  assert.match(seed!.lines!.join(" "), /own confirmation/);
  const code = Object.fromEntries(api!.code!);
  assert.match(code.Command!, /^node \.\/api\.cjs --name "two words" ""/);
  assert.match(
    code["Windows program that will run"]!,
    /^C:\/node\/node\.exe C:\/node\/tool\.js \.\/api\.cjs/,
  );
  assert.equal(code["Readiness check command"], "node ./ready.cjs");
  assert.deepEqual(api!.facts, [
    ["Folder", "server"],
    ["Waits for", "db"],
    ["Web address", "http://127.0.0.1:3000/"],
  ]);
  const text = JSON.stringify(plan);
  assert.ok(!text.includes("abcdef123456"));
  assert.ok(!text.includes("never"));
  // The whole specification stays available for each step.
  for (const item of plan.sections[0]!.items)
    assert.match(item.more!.text, /"adapter"/);
});

test("the plan says how each step is known to be ready", () => {
  const cache = planReport(t, {
    root: ".",
    profile: "dev",
    order: ["cache"],
    services: manifest.services,
    windowsExecutables: new Map(),
  }).sections[0]!.items[0]!;
  assert.deepEqual(cache.facts!.slice(1), [
    ["Ready when", "Port 6379 accepts connections"],
    ["Ready when", "http://127.0.0.1:3001/ok answers 200"],
  ]);
});

test("a result page has no script and escapes the project's text", () => {
  const hostile = '<img src=x onerror="alert(1)">';
  const html = reportHtml(
    nonce,
    detailsReport(t, hostile, [[hostile, hostile]], { value: hostile }),
  );
  assert.match(html, /default-src 'none'; style-src 'nonce-d+';/);
  // Only real tags matter: the escaped text may mention anything.
  assert.doesNotMatch(html, /<script|<img|<[^>]+\s(?:on[a-z]+|style)=/);
  assert.throws(
    () => reportHtml("short", detailsReport(t, "a", [], {})),
    /nonce-invalid/,
  );
});

test("the analysis names findings in words, per folder", () => {
  const report = scanReport(t, [
    {
      label: "app",
      detections: [
        {
          path: "package.json",
          kind: "nextjs",
          confidence: "high",
          detail: "",
          packageManager: "pnpm",
          scripts: ["dev", "build"],
        },
        {
          path: "package.json",
          kind: "database",
          confidence: "medium",
          detail: "",
          databaseEngine: "postgresql",
          databaseSource: "dependency",
        },
      ],
    },
    { label: "empty", detections: [] },
  ]);
  assert.equal(
    report.summary,
    "Findings: 2. Vivativo only read files; nothing ran.",
  );
  const [first, second] = report.sections[0]!.items;
  assert.equal(first!.title, "Next.js");
  assert.deepEqual(first!.facts, [
    ["Package manager", "pnpm"],
    ["Scripts", "dev, build"],
  ]);
  assert.equal(second!.title, "Database: PostgreSQL");
  assert.equal(second!.badge, "Needs your review");
  assert.deepEqual(report.sections[1]!.items, []);
  assert.ok(report.sections[1]!.empty);
});

test("the computer check puts problems first with what to do", () => {
  const report = doctorReport(
    t,
    [
      { id: "sdk", status: "ok", detail: "C:/Sdk" },
      { id: "acceleration", status: "skipped" },
      { id: "jdk", status: "problem", code: "jdk-missing" },
    ],
    "win32 x64",
  );
  assert.equal(report.title, "Things to fix: 1");
  assert.deepEqual(
    report.sections[0]!.items.map((item) => item.status),
    ["problem", "ready", "off"],
  );
  assert.match(report.sections[0]!.items[0]!.advice!, /\(jdk-missing\)$/);
  assert.equal(
    doctorReport(t, [{ id: "sdk", status: "skipped" }], "").title,
    "No problems in what could be checked",
  );
});

test("compatible images are not repeated among the others", () => {
  const image = (api: number) => ({
    packageId: `system-images;android-${api};google_apis;x86_64`,
    api,
    flavor: "google_apis",
    abi: "x86_64",
  });
  const report = imagesReport(t, "C:/Sdk", [image(30), image(35)], [image(35)]);
  assert.deepEqual(
    report.sections.map((section) => section.items.map((item) => item.title)),
    [["Android API 35"], ["Android API 30"]],
  );
});
