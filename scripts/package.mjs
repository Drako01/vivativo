// Builds a VSIX from packages/extension and verifies what went into it.
// Nothing is published.
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import {
  disallowedLicenses,
  licenseTexts,
  productionDependencies,
  sbom,
} from "./dependencies.mjs";

const extension = resolve("packages/extension");
const manifest = JSON.parse(
  readFileSync(join(extension, "package.json"), "utf8"),
);
const output = resolve(`vivativo-${manifest.version}.vsix`);
const node = (args, options = {}) =>
  execFileSync(process.execPath, args, { encoding: "utf8", ...options });

/** The VSIX format rejects SVG images in the README; keep their alt text. */
function withoutSvgImages(markdown) {
  return markdown
    .replace(
      /<img\s[^>]*?\.svg[^>]*>/gi,
      (tag) => /alt="([^"]*)"/.exec(tag)?.[1] ?? "",
    )
    .replace(/!\[([^\]]*)\]\([^)]*\.svg[^)]*\)/gi, "$1");
}

node(["scripts/build.mjs"], { stdio: "inherit" });
// Copied only for packaging so the repository keeps one source of each.
const copies = ["LICENSE", "README.md", "CHANGELOG.md", "SECURITY.md"];
const generated = "THIRD_PARTY_LICENSES.txt";
const inventory = "sbom.cdx.json";
try {
  for (const name of copies) copyFileSync(name, join(extension, name));
  writeFileSync(
    join(extension, "README.md"),
    withoutSvgImages(readFileSync("README.md", "utf8")),
  );
  const dependencies = productionDependencies();
  if (disallowedLicenses(dependencies).length)
    throw new Error("A bundled licence needs review: run pnpm audit:release");
  writeFileSync(join(extension, generated), licenseTexts(dependencies));
  writeFileSync(
    join(extension, inventory),
    JSON.stringify(sbom(dependencies, manifest), null, 2) + "\n",
  );
  const vsce = createRequire(import.meta.url).resolve("@vscode/vsce/vsce");
  const run = (args) => node([vsce, ...args], { cwd: extension });
  const files = run(["ls", "--no-dependencies"])
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const required = [
    "package.json",
    "dist/extension.js",
    "dist/mcp.mjs",
    "dist/mcp-tools.json",
    "LICENSE",
    "README.md",
    generated,
    inventory,
    "assets/icon.png",
    "schemas/vivativo.schema.json",
    "l10n/bundle.l10n.es.json",
    "l10n/bundle.l10n.pt-br.json",
    ...(process.platform === "win32" && process.arch === "x64"
      ? ["dist/vivativo-job-runner.exe"]
      : []),
  ];
  const missing = required.filter((name) => !files.includes(name));
  const forbidden = files.filter((name) =>
    /(?:^|\/)(?:src|node_modules|tests)\/|\.map$|\.ts$|(?:^|\/)\.env|\.vsix$/.test(
      name,
    ),
  );
  if (missing.length || forbidden.length)
    throw new Error(
      `VSIX content check failed. Missing: ${missing.join(", ") || "none"}. Forbidden: ${forbidden.join(", ") || "none"}.`,
    );
  run([
    "package",
    "--no-dependencies",
    "--allow-missing-repository",
    "--out",
    output,
  ]);
  console.log(`Created ${output} with ${files.length} files.`);
} finally {
  for (const name of [...copies, generated, inventory])
    rmSync(join(extension, name), { force: true });
}
