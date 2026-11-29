import { test } from "node:test";
import assert from "node:assert/strict";
import { shimTarget } from "../packages/runtime/src/windows-shim";
import { parseManifest } from "../packages/contracts/src/manifest";

const cmdShim = `@ECHO off
IF EXIST "%dp0%\\node.exe" (
  SET "_prog=%dp0%\\node.exe"
)
endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\pnpm\\bin\\pnpm.cjs" %*
`;
const corepack = `@IF EXIST "%~dp0\\node.exe" (
  "%~dp0\\node.exe"  "%~dp0\\node_modules\\corepack\\dist\\pnpm.js" %*
) ELSE (
  node  "%~dp0\\node_modules\\corepack\\dist\\pnpm.js" %*
)
`;

test("the launcher formats npm and corepack generate are understood", () => {
  assert.equal(shimTarget(cmdShim), "node_modules\\pnpm\\bin\\pnpm.cjs");
  assert.equal(shimTarget(corepack), "node_modules\\corepack\\dist\\pnpm.js");
  assert.equal(
    shimTarget('"%_prog%" "%dp0%\\..\\typescript\\bin\\tsc" %*'),
    "..\\typescript\\bin\\tsc",
  );
});

test("other batch files are not interpreted", () => {
  for (const contents of [
    "@echo off\r\njava -jar gradle.jar %*",
    '"%dp0%\\tool.exe" %*',
    '"%dp0%\\a.js" %*\n"%dp0%\\b.js" %*',
    '"%dp0%\\%OTHER%.js" %*',
    '"%dp0%\\a.js" --flag %*',
  ])
    assert.equal(shimTarget(contents), undefined, contents);
});

test("a Next.js service cannot add a second reload mechanism", () => {
  const source = (strategy: string) =>
    JSON.stringify({
      version: 1,
      workspace: { name: "web", defaultProfile: "dev" },
      profiles: { dev: { services: ["web"] } },
      services: {
        web: {
          adapter: "nextjs",
          exec: { file: "pnpm", args: ["run", "dev"] },
          watch: { strategy },
        },
      },
    });
  assert.throws(() => parseManifest(source("restart")));
  assert.equal(
    parseManifest(source("native-hmr")).services.web?.watch?.strategy,
    "native-hmr",
  );
});
