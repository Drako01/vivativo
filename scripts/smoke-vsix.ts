// Installs and uninstalls the packaged VSIX in an isolated, clean VS Code.
import {
  downloadAndUnzipVSCode,
  resolveCliArgsFromVSCodeExecutablePath,
} from "@vscode/test-electron";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

async function main() {
  delete process.env.ELECTRON_RUN_AS_NODE;
  const { version } = JSON.parse(
    readFileSync("packages/extension/package.json", "utf8"),
  ) as { version: string };
  const vsix = resolve(`vivativo-${version}.vsix`);
  const executable = await downloadAndUnzipVSCode(
    process.env.VIVATIVO_VSCODE_VERSION ?? "1.99.0",
  );
  const [cli] = resolveCliArgsFromVSCodeExecutablePath(executable);
  const root = await mkdtemp(join(tmpdir(), "vivativo-vsix-"));
  const windows = process.platform === "win32";
  // The Windows CLI is a batch file; every argument here is quoted and ours.
  const quote = (value: string) => (windows ? `"${value}"` : value);
  const code = (...args: string[]) =>
    execFileSync(
      quote(cli!),
      [
        `--extensions-dir=${join(root, "extensions")}`,
        `--user-data-dir=${join(root, "profile")}`,
        ...args,
      ].map(quote),
      { encoding: "utf8", shell: windows, timeout: 120000 },
    );
  const installed = () =>
    code("--list-extensions", "--show-versions")
      .toLowerCase()
      .includes(`armotusitio.vivativo@${version}`);
  try {
    code("--install-extension", vsix);
    assert.ok(installed(), "extension was not installed");
    code("--uninstall-extension", "armotusitio.vivativo");
    assert.ok(!installed(), "extension was not uninstalled");
    console.log("VSIX installed and uninstalled in a clean VS Code.");
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 10 }).catch(
      () => undefined,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
