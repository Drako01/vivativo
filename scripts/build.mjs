import { build } from "esbuild";
await build({
  entryPoints: ["packages/extension/src/extension.ts"],
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  external: ["vscode"],
  outfile: "packages/extension/dist/extension.js",
  sourcemap: true,
});
