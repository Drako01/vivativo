import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";

const dist = resolve("packages/extension/dist");
const helper = join(dist, "vivativo-job-runner.exe");
mkdirSync(dist, { recursive: true });
rmSync(helper, { force: true });
let digest = "";
if (process.platform === "win32" && process.arch === "x64") {
  const system = process.env.SystemRoot;
  if (!system || !isAbsolute(system))
    throw new Error("Windows system directory is unavailable");
  const compiler = join(
    system,
    "Microsoft.NET",
    "Framework64",
    "v4.0.30319",
    "csc.exe",
  );
  execFileSync(
    compiler,
    [
      "/nologo",
      "/target:exe",
      "/platform:x64",
      "/optimize+",
      "/out:" + helper,
      resolve("packages/runtime/native/windows/JobRunner.cs"),
    ],
    { timeout: 20000, stdio: "inherit" },
  );
  digest = createHash("sha256").update(readFileSync(helper)).digest("hex");
}
await build({
  entryPoints: ["packages/extension/src/extension.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  // Database drivers load these optional add-ons only on explicit request.
  external: [
    "vscode",
    "pg-native",
    "kerberos",
    "@mongodb-js/zstd",
    "@aws-sdk/credential-providers",
    "gcp-metadata",
    "snappy",
    "socks",
    "aws4",
    "mongodb-client-encryption",
  ],
  outfile: "packages/extension/dist/extension.js",
  sourcemap: true,
  define: {
    __VIVATIVO_WINDOWS_HELPER_SHA256__: JSON.stringify(digest),
  },
});
// MCP server for Lola (ArmotuSitio IDE) and other MCP clients: ESM, so its default export is the server definition.
await build({
  entryPoints: ["packages/extension/src/mcp.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  outfile: "packages/extension/dist/mcp.mjs",
  define: {
    __VIVATIVO_VERSION__: JSON.stringify(
      JSON.parse(readFileSync("packages/extension/package.json", "utf8"))
        .version,
    ),
  },
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
});
execFileSync(
  process.execPath,
  [
    resolve("node_modules/@armotusitio/mcp-kit/dist/manifest-cli.js"),
    "packages/extension/dist/mcp.mjs",
    "packages/extension/dist/mcp-tools.json",
  ],
  { stdio: "inherit" },
);
