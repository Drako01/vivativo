// Builds a VSIX from packages/extension and verifies what went into it.
// Nothing is published.
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";

const extension = resolve("packages/extension");
const manifest = JSON.parse(
  readFileSync(join(extension, "package.json"), "utf8"),
);
const output = resolve(`vivativo-${manifest.version}.vsix`);
const node = (args, options = {}) =>
  execFileSync(process.execPath, args, { encoding: "utf8", ...options });

/** Collects the license text of every bundled production dependency. */
function thirdPartyLicenses() {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error("Run this script through pnpm");
  const byLicense = JSON.parse(
    node([pnpm, "licenses", "list", "--prod", "--json"]),
  );
  const sections = [];
  for (const entry of Object.values(byLicense).flat()) {
    for (const [index, path] of entry.paths.entries()) {
      const files = readdirSync(path).filter((name) =>
        /^(?:licen[sc]e|copying|notice)/i.test(name),
      );
      const text = files.length
        ? files.map((name) => readFileSync(join(path, name), "utf8").trim())
        : [
            `No license file is distributed; package.json declares ${entry.license}.`,
          ];
      sections.push(
        `${entry.name} ${entry.versions[index] ?? ""} (${entry.license})\n\n${text.join("\n\n")}`,
      );
    }
  }
  return sections.sort().join(`\n\n${"-".repeat(72)}\n\n`) + "\n";
}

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
try {
  for (const name of copies) copyFileSync(name, join(extension, name));
  writeFileSync(
    join(extension, "README.md"),
    withoutSvgImages(readFileSync("README.md", "utf8")),
  );
  writeFileSync(join(extension, generated), thirdPartyLicenses());
  const vsce = createRequire(import.meta.url).resolve("@vscode/vsce/vsce");
  const run = (args) => node([vsce, ...args], { cwd: extension });
  const files = run(["ls", "--no-dependencies"])
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const required = [
    "package.json",
    "dist/extension.js",
    "LICENSE",
    "README.md",
    generated,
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
  for (const name of [...copies, generated])
    rmSync(join(extension, name), { force: true });
}
