import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Detection } from "../../contracts/src/adapter";
import { detectNodeProject } from "./node-project";
import { composeDatabases, isSQLiteFile } from "./database";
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
          const project = await detectNodeProject(root, path);
          detections.push({
            path: rel,
            kind: project.kind,
            confidence: project.ambiguous ? "medium" : "high",
            packageManager: project.packageManager,
            scripts: project.scripts,
            detail: project.ambiguous
              ? "Conflicting package manager evidence; choose manually"
              : "scripts: " + project.scripts.join(", "),
          });
          for (const engine of project.databases)
            detections.push({
              path: rel,
              kind: "database",
              confidence: "medium",
              detail: "Driver dependency; runtime not verified",
              databaseEngine: engine,
              databaseSource: "dependency",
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
        try {
          if (kind === "compose" && (await stat(path)).size <= 256 * 1024)
            detections.push(
              ...composeDatabases(await readFile(path, "utf8"), rel),
            );
          if (
            /\.(?:sqlite3?|db)$/i.test(entry.name) &&
            (await isSQLiteFile(path))
          )
            detections.push({
              path: rel,
              kind: "database",
              confidence: "high",
              detail: "SQLite header; no records inspected",
              databaseEngine: "sqlite",
              databaseSource: "sqlite-file",
            });
        } catch {
          // Unreadable candidates are not evidence of a database.
        }
      }
    }
  }
  await visit(root, 0);
  return detections;
}
