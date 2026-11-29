// Launches a real VS Code, the minimum supported version by default, once with
// a trusted workspace and once in Restricted Mode.
import { downloadAndUnzipVSCode } from "@vscode/test-electron";
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const version = process.env.VIVATIVO_VSCODE_VERSION ?? "1.99.0";
const suite = resolve("tests/extension-host/dist/suite.js");

async function workspace(root: string) {
  const folder = join(root, "workspace");
  await mkdir(folder, { recursive: true });
  await writeFile(
    join(folder, "package.json"),
    JSON.stringify({
      packageManager: "pnpm@10.11.0",
      scripts: { dev: "node server.js" },
    }),
  );
  // Executing this manifest would create the marker file.
  await writeFile(
    join(folder, "vivativo.json"),
    JSON.stringify({
      version: 1,
      workspace: { name: "host", defaultProfile: "dev" },
      profiles: { dev: { services: ["marker"] } },
      services: {
        marker: {
          kind: "job",
          adapter: "command",
          exec: {
            file: "node",
            args: ["-e", "require('fs').writeFileSync('executed','')"],
          },
        },
      },
    }),
  );
  return folder;
}

// runTests() always disables Workspace Trust, so VS Code is launched directly.
function launch(executable: string, args: string[], trusted: boolean) {
  return new Promise<void>((done, fail) => {
    const child = spawn(executable, args, {
      stdio: "inherit",
      timeout: 240000,
      env: { ...process.env, VIVATIVO_EXPECT_TRUSTED: String(trusted) },
    });
    child.once("error", fail);
    child.once("exit", (code, signal) =>
      code === 0
        ? done()
        : fail(new Error(`VS Code exited with ${code ?? signal}`)),
    );
  });
}

async function main() {
  // Set by editors and terminals; it would start Electron as plain Node.
  delete process.env.ELECTRON_RUN_AS_NODE;
  await build({
    entryPoints: ["tests/extension-host/suite.ts"],
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    external: ["vscode"],
    outfile: suite,
  });
  const executable = await downloadAndUnzipVSCode(version);
  for (const trusted of [true, false]) {
    const root = await mkdtemp(join(tmpdir(), "vivativo-host-"));
    try {
      const folder = await workspace(root);
      const profile = join(root, "profile");
      await mkdir(join(profile, "User"), { recursive: true });
      await writeFile(
        join(profile, "User", "settings.json"),
        JSON.stringify({
          "security.workspace.trust.startupPrompt": "never",
          "security.workspace.trust.banner": "never",
          "telemetry.telemetryLevel": "off",
          "update.mode": "none",
        }),
      );
      await launch(
        executable,
        [
          folder,
          "--no-sandbox",
          "--disable-gpu-sandbox",
          "--disable-updates",
          "--disable-extensions",
          "--skip-welcome",
          "--skip-release-notes",
          `--user-data-dir=${profile}`,
          `--extensions-dir=${join(root, "extensions")}`,
          `--extensionDevelopmentPath=${resolve("packages/extension")}`,
          `--extensionTestsPath=${suite}`,
          ...(trusted ? ["--disable-workspace-trust"] : []),
        ],
        trusted,
      );
    } finally {
      await rm(root, { recursive: true, force: true, maxRetries: 10 }).catch(
        () => undefined,
      );
    }
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
