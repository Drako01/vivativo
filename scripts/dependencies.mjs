// The production dependencies that ship inside the extension: one listing used
// for the licence audit, the bundled licence texts and the SBOM.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Permissive licences accepted in the bundle. Anything else needs review. */
export const ALLOWED_LICENSES = new Set([
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "MIT",
]);

export function productionDependencies() {
  const pnpm = process.env.npm_execpath;
  if (!pnpm) throw new Error("Run this script through pnpm");
  const byLicense = JSON.parse(
    execFileSync(
      process.execPath,
      [pnpm, "licenses", "list", "--prod", "--json"],
      { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
    ),
  );
  return Object.values(byLicense)
    .flat()
    .flatMap((entry) =>
      entry.paths.map((path, index) => ({
        name: entry.name,
        version: entry.versions[index] ?? "",
        license: entry.license,
        path,
      })),
    )
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
    );
}

export function disallowedLicenses(dependencies) {
  return dependencies.filter((item) => !ALLOWED_LICENSES.has(item.license));
}

/** The licence texts distributed with the given dependencies. */
export function licenseTexts(dependencies) {
  const sections = dependencies.map((item) => {
    const files = readdirSync(item.path).filter((name) =>
      /^(?:licen[sc]e|copying|notice)/i.test(name),
    );
    const text = files.length
      ? files.map((name) => readFileSync(join(item.path, name), "utf8").trim())
      : [
          `No license file is distributed; package.json declares ${item.license}.`,
        ];
    return `${item.name} ${item.version} (${item.license})\n\n${text.join("\n\n")}`;
  });
  return sections.join(`\n\n${"-".repeat(72)}\n\n`) + "\n";
}

/** A CycloneDX 1.5 component inventory. */
export function sbom(dependencies, application) {
  const purl = (name, version) =>
    `pkg:npm/${name.replace(/^@/, "%40")}@${version}`;
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    version: 1,
    metadata: {
      component: {
        type: "application",
        name: application.name,
        version: application.version,
        licenses: [{ license: { id: application.license } }],
      },
    },
    components: dependencies.map((item) => ({
      type: "library",
      name: item.name,
      version: item.version,
      purl: purl(item.name, item.version),
      "bom-ref": purl(item.name, item.version),
      licenses: [{ license: { id: item.license } }],
    })),
  };
}
