import { readdir, stat, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Detection } from "../../contracts/src/adapter";
const ignored = new Set([
  ".git",
  "node_modules",
  "build",
  "dist",
  ".gradle",
  ".local",
  ".next",
  "vendor",
  "target",
]);
const known: Record<string, string> = {
  "go.mod": "go",
  "pom.xml": "jvm",
  "build.gradle.kts": "gradle",
  "build.gradle": "gradle",
  "settings.gradle": "gradle",
  "settings.gradle.kts": "gradle",
  gradlew: "android-wrapper",
  "pubspec.yaml": "flutter",
  "pyproject.toml": "python",
  "composer.json": "php",
  "Cargo.toml": "rust",
  "compose.yaml": "compose",
  "compose.yml": "compose",
  "docker-compose.yml": "compose",
  "docker-compose.yaml": "compose",
  "start.sh": "launcher",
  Makefile: "make",
  "pnpm-workspace.yaml": "pnpm",
  "tasks.json": "tasks",
  "devcontainer.json": "devcontainer",
  "vivativo.yaml": "vivativo",
  "vivativo.json": "vivativo",
};
export async function scan(root: string): Promise<Detection[]> {
  const detections: Detection[] = [];
  let budget = 2500;
  async function visit(dir: string, depth: number) {
    if (depth > 5 || budget <= 0) return;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (--budget < 0) return;
      if (entry.isSymbolicLink() || ignored.has(entry.name)) continue;
      const path = join(dir, entry.name),
        rel = relative(root, path);
      if (entry.isDirectory()) {
        await visit(path, depth + 1);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name === "package.json") {
        try {
          if ((await stat(path)).size > 128 * 1024) continue;
          const pkg = JSON.parse(await readFile(path, "utf8"));
          const deps = { ...pkg.dependencies, ...pkg.devDependencies };
          const kind = deps.next ? "nextjs" : deps.react ? "react" : "node";
          const scripts = Object.keys(pkg.scripts ?? {}).filter((k) =>
            ["dev", "start", "build", "watch"].includes(k),
          );
          detections.push({
            path: rel,
            kind,
            confidence: "high",
            detail: "scripts: " + scripts.join(", "),
          });
        } catch {
          detections.push({
            path: rel,
            kind: "node",
            confidence: "medium",
            detail: "Unreadable package metadata",
          });
        }
      } else {
        const kind =
          known[entry.name] ??
          (entry.name.endsWith(".sln") ? "dotnet" : undefined);
        if (kind)
          detections.push({
            path: rel,
            kind,
            confidence: "high",
            detail: "Declarative evidence",
          });
      }
    }
  }
  await visit(root, 0);
  return detections;
}
