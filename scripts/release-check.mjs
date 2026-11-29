// Refuses to publish unless the commit was prepared as a release.
// Usage: node scripts/release-check.mjs <version>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Every reason this tree cannot be published as the requested version. */
export function releaseProblems({ requested, manifest, changelog }) {
  const problems = [];
  if (!/^\d+\.\d+\.\d+$/.test(requested ?? ""))
    return ["Type the version as three numbers, for example 1.0.0."];
  if (manifest.version !== requested)
    problems.push(
      `packages/extension/package.json is at ${manifest.version}, not ${requested}.`,
    );
  // The owner removes it in the commit that approves the release.
  if (manifest.private)
    problems.push(
      'packages/extension/package.json still has "private": true; remove it in the approved release commit.',
    );
  const heading = changelog
    .split(/\r?\n/)
    .find(
      (line) =>
        line === `## ${requested}` || line.startsWith(`## ${requested} `),
    );
  if (!heading) problems.push(`CHANGELOG.md has no "## ${requested}" section.`);
  else if (/unreleased/i.test(heading))
    problems.push(`CHANGELOG.md still marks ${requested} as Unreleased.`);
  return problems;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const problems = releaseProblems({
    requested: process.argv[2],
    manifest: JSON.parse(
      readFileSync("packages/extension/package.json", "utf8"),
    ),
    changelog: readFileSync("CHANGELOG.md", "utf8"),
  });
  for (const problem of problems)
    console.log(`::error title=Release::${problem}`);
  if (problems.length) process.exit(1);
  console.log(`Version ${process.argv[2]} is prepared for release.`);
}
