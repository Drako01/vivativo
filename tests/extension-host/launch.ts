// Shared by the suites that run code inside a real VS Code.
import { downloadAndUnzipVSCode } from "@vscode/test-electron";
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const version = process.env.VIVATIVO_VSCODE_VERSION ?? "1.99.0";

export async function bundleSuite(
  entry: string,
  outfile: string,
): Promise<string> {
  const suite = resolve(outfile);
  await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    external: ["vscode"],
    outfile: suite,
  });
  return suite;
}

/**
 * Downloads the VS Code under test if needed and returns a launcher.
 * `runTests()` always disables Workspace Trust, so VS Code is spawned directly.
 */
export async function vscodeLauncher() {
  // Set by editors and terminals; it would start Electron as plain Node.
  delete process.env.ELECTRON_RUN_AS_NODE;
  const executable = await downloadAndUnzipVSCode(version);
  return (
    options: {
      folder: string;
      profile: string;
      extensions: string;
      suite: string;
      args?: string[];
    },
    env: Record<string, string> = {},
  ) =>
    new Promise<void>((done, fail) => {
      const child = spawn(
        executable,
        [
          options.folder,
          "--no-sandbox",
          "--disable-gpu-sandbox",
          "--disable-updates",
          "--disable-extensions",
          "--skip-welcome",
          "--skip-release-notes",
          `--user-data-dir=${options.profile}`,
          `--extensions-dir=${options.extensions}`,
          `--extensionDevelopmentPath=${resolve("packages/extension")}`,
          `--extensionTestsPath=${options.suite}`,
          ...(options.args ?? []),
        ],
        {
          stdio: "inherit",
          timeout: 240000,
          env: { ...process.env, ...env },
        },
      );
      child.once("error", fail);
      child.once("exit", (code, signal) =>
        code === 0
          ? done()
          : fail(new Error(`VS Code exited with ${code ?? signal}`)),
      );
    });
}
