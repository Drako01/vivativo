import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { directory } from "../../runtime/src/paths";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import { changeKind, normalizeReloadPath } from "../../core/src/reload";

export function parseReloadModules(value: string): string[] {
  if (value.length > 2048) throw new Error("reload-module-list-invalid");
  if (!value.trim()) return [];
  const modules = value.split(",").map((part) => part.trim());
  if (
    modules.length > 16 ||
    modules.some(
      (module) =>
        !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(module) ||
        module.length > 160,
    ) ||
    new Set(modules).size !== modules.length
  )
    throw new Error("reload-module-list-invalid");
  return modules.sort();
}

export async function reviewReloadModules(
  root: string,
  project: string,
  main: string,
  extra: string[],
) {
  const modules = parseReloadModules(extra.join(","));
  if (modules.includes(main)) throw new Error("reload-module-duplicate");
  const base = await realpath(root);
  const cwd = await directory(base, project);
  const hash = createHash("sha256");
  const sources: string[] = [];
  const add = (value: string) => {
    hash.update(JSON.stringify(value)).update("\n");
  };
  for (const module of modules) {
    const location = await directory(cwd, module);
    const source = await directory(location, "src");
    if (
      location !== resolve(cwd, module) ||
      source !== resolve(location, "src")
    )
      throw new Error("reload-module-alias-denied");
    const path = normalizeReloadPath(relative(base, location));
    if (!path) throw new Error("reload-module-path-invalid");
    // A source tree inside an ignored output folder would never trigger reload.
    if (changeKind(`${path}/src/Probe.kt`) !== "source")
      throw new Error("reload-module-never-watched");
    sources.push(path);
    add(path);
    let hasBuild = false;
    for (const name of [
      "build.gradle",
      "build.gradle.kts",
      "gradle.properties",
      "gradle.lockfile",
    ]) {
      add(name);
      try {
        const bytes = await readBoundedFile(cwd, join(module, name), 4194304);
        add(createHash("sha256").update(bytes).digest("hex"));
        if (name.startsWith("build.gradle")) hasBuild = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        add("absent");
      }
    }
    if (!hasBuild) throw new Error("reload-module-build-not-found");
  }
  return { modules, sources, digest: hash.digest("hex") };
}
