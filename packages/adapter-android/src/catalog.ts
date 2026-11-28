import { readdir, realpath } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { resolveApk } from "./metadata";

export interface ApkCandidate {
  metadataPath: string;
  applicationId: string;
  variant: string;
  apk: string;
}

export async function catalogApks(
  root: string,
  signal: AbortSignal,
): Promise<ApkCandidate[]> {
  const base = await realpath(root);
  const pending = [base];
  const found: ApkCandidate[] = [];
  const ignored = new Set([
    ".git",
    ".gradle",
    ".idea",
    "node_modules",
    "intermediates",
    "dist",
  ]);
  let inspected = 0;
  while (pending.length) {
    signal.throwIfAborted();
    const folder = pending.shift()!;
    const parts = relative(base, folder).split(sep);
    if (parts.length > 12) continue;
    const entries = await readdir(folder, { withFileTypes: true });
    for (const entry of entries) {
      signal.throwIfAborted();
      if (++inspected > 20000) throw new Error("apk-catalog-budget-exceeded");
      if (entry.isSymbolicLink() || ignored.has(entry.name)) continue;
      const path = join(folder, entry.name);
      if (entry.isDirectory()) pending.push(path);
      else if (entry.isFile() && entry.name === "output-metadata.json") {
        const metadataPath = relative(base, path);
        if (!/(^|[\\/])build[\\/]outputs[\\/]apk[\\/]/.test(metadataPath))
          continue;
        try {
          const artifact = await resolveApk(base, metadataPath);
          found.push({ metadataPath, ...artifact });
          if (found.length >= 100) return found;
        } catch {
          // Incomplete or split APK outputs are not deployable candidates.
        }
      }
    }
  }
  return found.sort((a, b) => a.metadataPath.localeCompare(b.metadataPath));
}
