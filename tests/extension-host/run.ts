// Launches a real VS Code, the minimum supported version by default, once with
// a trusted workspace and once in Restricted Mode.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundleSuite, vscodeLauncher } from "./launch";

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

async function main() {
  const suite = await bundleSuite(
    "tests/extension-host/suite.ts",
    "tests/extension-host/dist/suite.js",
  );
  const launch = await vscodeLauncher();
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
        {
          folder,
          profile,
          extensions: join(root, "extensions"),
          suite,
          args: trusted ? ["--disable-workspace-trust"] : [],
        },
        { VIVATIVO_EXPECT_TRUSTED: String(trusted) },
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
