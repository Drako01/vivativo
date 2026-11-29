import { lstat, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { databasesFromDependencies } from "./database";

export type PackageManager = "pnpm" | "npm" | "yarn" | "bun";
const lockfiles: Record<string, PackageManager> = {
  "pnpm-lock.yaml": "pnpm",
  "package-lock.json": "npm",
  "npm-shrinkwrap.json": "npm",
  "yarn.lock": "yarn",
  "bun.lock": "bun",
  "bun.lockb": "bun",
};
const metadata = z.object({
  packageManager: z.string().optional(),
  scripts: z.record(z.string(), z.string()).default({}),
  dependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
});

async function regularFile(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

export async function detectNodeProject(root: string, manifestPath: string) {
  const boundary = resolve(root);
  const path = resolve(manifestPath);
  const inside = relative(boundary, path);
  if (inside === ".." || inside.startsWith(".." + sep) || isAbsolute(inside))
    throw new Error("path-outside-workspace");
  const info = await lstat(path);
  if (!info.isFile() || info.size > 128 * 1024)
    throw new Error("invalid-package-metadata");
  const pkg = metadata.parse(JSON.parse(await readFile(path, "utf8")));
  const declared = /^(pnpm|npm|yarn|bun)@\S+$/.exec(pkg.packageManager ?? "");
  const manager = declared?.[1] as PackageManager | undefined;
  let candidates: PackageManager[] = [];
  let current = dirname(path);
  while (true) {
    const found = new Set<PackageManager>();
    for (const [file, value] of Object.entries(lockfiles)) {
      if (await regularFile(join(current, file))) found.add(value);
    }
    candidates = [...found];
    if (candidates.length || current === boundary) break;
    const parent = dirname(current);
    if (parent === current) throw new Error("path-outside-workspace");
    current = parent;
  }
  const ambiguous =
    candidates.length > 1 ||
    (manager !== undefined &&
      candidates.length > 0 &&
      !candidates.includes(manager)) ||
    (pkg.packageManager !== undefined && !manager);
  const packageManager = ambiguous ? undefined : (manager ?? candidates[0]);
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const kind = deps.next ? "nextjs" : deps.react ? "react" : "node";
  const scripts = ["dev", "start", "build", "watch"].filter((key) =>
    Object.hasOwn(pkg.scripts, key),
  );
  const databases = databasesFromDependencies(Object.keys(deps));
  return { kind, scripts, packageManager, ambiguous, databases };
}
