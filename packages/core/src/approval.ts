import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { directory } from "../../runtime/src/paths";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import {
  healthCommands,
  serviceCommand,
  type Manifest,
} from "../../contracts/src/manifest";
import { dependencyOrder } from "./dag";
import { composeInputs } from "../../runtime/src/compose-inputs";
import {
  resolveWindowsExecutable,
  type WindowsExecutable,
} from "../../runtime/src/windows-command";

const metadata = [
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "go.mod",
  "go.sum",
  "go.work",
  "composer.json",
  "composer.lock",
  "pyproject.toml",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
  "gradlew",
  "gradlew.bat",
  "compose.yaml",
  "compose.yml",
  "docker-compose.yaml",
  "docker-compose.yml",
  "start.sh",
  "Makefile",
];
const limit = 4 * 1024 * 1024;

export async function review(
  root: string,
  manifest: Manifest,
  profile: string,
  source: string,
) {
  const order = dependencyOrder(manifest, profile);
  const base = await realpath(root);
  const hash = createHash("sha256");
  const add = (value: string) => {
    hash.update(JSON.stringify(value)).update("\n");
  };
  add(base);
  add(profile);
  add(source);
  add(process.platform);
  const windowsExecutables = new Map<string, WindowsExecutable>();
  const seen = new Set<string>();
  let bytes = 0;
  const fingerprint = async (path: string, required: boolean) => {
    if (seen.has(path)) return;
    if (seen.size >= 4096) throw new Error("evidence-budget-exceeded");
    seen.add(path);
    add(path);
    try {
      const contents = await readBoundedFile(base, path, limit);
      bytes += contents.length;
      if (bytes > 32 * 1024 * 1024) throw new Error("evidence-budget-exceeded");
      add(createHash("sha256").update(contents).digest("hex"));
    } catch (error) {
      if (required || (error as NodeJS.ErrnoException).code !== "ENOENT")
        throw error;
      add("absent");
    }
  };
  for (const id of order) {
    const spec = manifest.services[id]!;
    const cwd = await directory(base, spec.cwd);
    add(id);
    add(cwd);
    add(JSON.stringify(spec));
    if (spec.compose) {
      const file = join(relative(base, cwd), spec.compose.file);
      await fingerprint(file, true);
      // Included, extended and env files change what Compose would run. Only
      // their digests are recorded.
      for (const input of await composeInputs(base, file))
        await fingerprint(input.path, input.required);
      await fingerprint(join(relative(base, cwd), ".env"), false);
    }
    const checks = healthCommands(spec.health);
    const main = serviceCommand(spec);
    if (!main && !spec.compose && !checks.length) continue;
    if (process.platform === "win32")
      for (const check of checks)
        add(JSON.stringify(await resolveWindowsExecutable(check.file)));
    if (main && process.platform === "win32" && spec.mode === "managed") {
      const executable = await resolveWindowsExecutable(main.file);
      windowsExecutables.set(id, executable);
      add(JSON.stringify(executable));
    }
    const argumentsToTrack = [...(main ? [main] : []), ...checks].flatMap(
      (command) => [command.file, ...command.args],
    );
    for (const arg of argumentsToTrack) {
      if (arg.startsWith("./") || arg.startsWith(".\\"))
        await fingerprint(join(relative(base, cwd), arg), true);
      else if (/^[\w.-]+\.(?:[cm]?js|ts|sh|py|ps1|cmd|bat)$/i.test(arg))
        await fingerprint(join(relative(base, cwd), arg), false);
    }
    let current = cwd;
    while (true) {
      for (const name of metadata)
        await fingerprint(join(relative(base, current), name), false);
      if (current === base) break;
      const parent = dirname(current);
      if (parent === current) throw new Error("path-escape");
      current = parent;
    }
  }
  return { order, digest: hash.digest("hex"), windowsExecutables };
}
