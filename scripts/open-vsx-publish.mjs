// Publishes the verified VSIX to Open VSX with trusted publishing.
// Usage: node scripts/open-vsx-publish.mjs <file.vsix> <version>
//
// Transient failures are retried; a rejected identity fails at once. A version
// the registry accepted but still holds back (unverified namespace or a
// publish-time scan) is reported as a warning: the cause is on its side.
import { spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const INACTIVE = /already published, but currently isn't active/;
const REJECTED =
  /Invalid access token|trusted publisher|OIDC|ID token|unauthori[sz]ed|forbidden/i;

/** @returns {"published" | "inactive" | "fatal" | "retry"} */
export function classify(output, exitCode) {
  if (exitCode === 0) return "published";
  if (INACTIVE.test(output)) return "inactive";
  return REJECTED.test(output) ? "fatal" : "retry";
}

export async function publishWithRetry({
  run,
  sleep,
  log,
  attempts = 3,
  baseDelayMs = 10_000,
}) {
  for (let attempt = 1; ; attempt++) {
    const { code, output } = await run();
    const kind = classify(output, code);
    if (kind === "published" || kind === "inactive") return kind;
    if (kind === "fatal" || attempt >= attempts)
      throw new Error(
        `ovsx publish failed after ${attempt} attempt(s):\n${output}`,
      );
    log(`ovsx publish failed (attempt ${attempt} of ${attempts}); retrying.`);
    await sleep(baseDelayMs * 3 ** (attempt - 1));
  }
}

/** Stored tokens are removed so only the short-lived identity can be used. */
export function publishEnvironment(environment) {
  const env = { ...environment };
  delete env.OVSX_PAT;
  delete env.OVSX_TOKEN;
  return env;
}

function runOvsx(vsix) {
  // The package's own script, run by Node: no command shell is involved.
  const manifest = createRequire(import.meta.url).resolve("ovsx/package.json");
  const { bin } = JSON.parse(readFileSync(manifest, "utf8"));
  const script = join(
    dirname(manifest),
    typeof bin === "string" ? bin : bin.ovsx,
  );
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [script, "publish", vsix, "--skip-duplicate", "--trusted-publishing"],
      {
        env: publishEnvironment(process.env),
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let output = "";
    const collect = (chunk) => {
      output += chunk;
      process.stdout.write(chunk);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (error) => resolve({ code: 1, output: String(error) }));
    child.on("close", (code) => resolve({ code: code ?? 1, output }));
  });
}

async function isActive(url, version) {
  try {
    const body = await (await fetch(url)).json();
    return !body.error && body.version === version;
  } catch {
    return false;
  }
}

function report(level, message) {
  console.log(`::${level} title=Open VSX::${message}`);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `**Open VSX:** ${message}\n`,
    );
}

async function main() {
  const [vsix, version] = process.argv.slice(2);
  if (!vsix || !version)
    throw new Error(
      "Usage: node scripts/open-vsx-publish.mjs <file.vsix> <version>",
    );
  const { publisher, name } = JSON.parse(
    readFileSync("packages/extension/package.json", "utf8"),
  );
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
  const kind = await publishWithRetry({
    run: () => runOvsx(vsix),
    sleep,
    log: console.log,
  });
  const url = `https://open-vsx.org/api/${publisher}/${name}/${version}`;
  const deadline = Date.now() + 300_000;
  let active = false;
  while (kind === "published" && !active && Date.now() < deadline) {
    active = await isActive(url, version);
    if (!active) await sleep(15_000);
  }
  if (active) report("notice", `${publisher}.${name} ${version} is live.`);
  else
    report(
      "warning",
      `${publisher}.${name} ${version} was sent but is not active yet. Check https://open-vsx.org/user-settings/extensions`,
    );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
