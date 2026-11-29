// Decides whether a run publishes, and which version. A push to main publishes
// only when it changes the extension version; a manual run publishes the typed
// one. release-check.mjs then verifies that version was prepared.
// Usage (in the publish workflow): node scripts/release-plan.mjs
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const MANIFEST = "packages/extension/package.json";
// What GitHub sends as the previous commit when there is none.
const NO_COMMIT = /^0*$/;

export function releasePlan({ event, version, previous, requested }) {
  return event === "workflow_dispatch"
    ? { publish: true, version: requested }
    : { publish: version !== previous, version };
}

const versionOf = (manifest) => JSON.parse(manifest).version;

function main({ EVENT, BEFORE = "", REQUESTED, GITHUB_OUTPUT }) {
  const base = NO_COMMIT.test(BEFORE) ? "HEAD^" : BEFORE;
  const version = versionOf(readFileSync(MANIFEST, "utf8"));
  // An unreadable previous version fails the run: it never counts as a change.
  const previous = versionOf(
    execFileSync("git", ["show", `${base}:${MANIFEST}`], { encoding: "utf8" }),
  );
  const plan = releasePlan({
    event: EVENT,
    version,
    previous,
    requested: REQUESTED,
  });
  console.log(
    `::notice title=Release plan::Version ${version}, before ${previous}. Publish: ${plan.publish}.`,
  );
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `publish=${plan.publish}\nversion=${plan.version}\n`,
    );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.env);
