import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { directory } from "../../runtime/src/paths";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import { parseReloadModules } from "./reload-modules";

const maxModules = 16;
const buildFiles = ["build.gradle.kts", "build.gradle"];
// `project(":a:b")`, `project(':a')` and `project(path = ":a")`.
const reference =
  /\bproject\s*\(\s*(?:path\s*[=:]\s*)?["']:([A-Za-z0-9_:-]+)["']|\bproject\s+["']:([A-Za-z0-9_:-]+)["']/g;

/**
 * Module paths referenced by the main-source dependencies of one build script.
 * Static and heuristic: Gradle is not executed.
 */
export function projectDependencies(script: string): string[] {
  const found = new Set<string>();
  const code = script.replace(/\/\*[\s\S]*?\*\/|(?<![:"'])\/\/[^\n]*/g, "");
  for (const line of code.split("\n")) {
    // Test-only dependencies do not change the debug APK.
    if (
      /\b\w*[tT]est\w*(?:Implementation|Api|CompileOnly|RuntimeOnly)\b/.test(
        line,
      )
    )
      continue;
    for (const match of line.matchAll(reference))
      found.add((match[1] ?? match[2]!).replaceAll(":", "/"));
  }
  return [...found].sort();
}

/**
 * Follows project dependencies from the application module to suggest which
 * modules Smart Reload should watch. The user reviews the suggestion.
 */
export async function suggestReloadModules(
  root: string,
  project: string,
  main: string,
): Promise<string[]> {
  const cwd = await directory(await realpath(root), project);
  const read = async (module: string) => {
    for (const name of buildFiles) {
      try {
        return (
          await readBoundedFile(cwd, join(module, name), 4 * 1024 * 1024)
        ).toString("utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
  };
  const seen = new Set([main]);
  const queue = [main];
  const suggested: string[] = [];
  for (const module of queue) {
    const script = await read(module);
    for (const next of script ? projectDependencies(script) : []) {
      if (seen.has(next) || suggested.length >= maxModules) continue;
      seen.add(next);
      try {
        parseReloadModules(next);
        await directory(cwd, join(next, "src"));
      } catch {
        // Relocated, generated or unsupported modules are left to the user.
        continue;
      }
      suggested.push(next);
      queue.push(next);
    }
  }
  return suggested.sort();
}
