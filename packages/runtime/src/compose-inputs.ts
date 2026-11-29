// The files a Compose file pulls in, so that plan approval covers them too.
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseDocument } from "yaml";
import { readBoundedFile } from "./bounded-file";

export interface ComposeInput {
  /** Relative to the workspace root. */
  path: string;
  required: boolean;
}

const maxFiles = 32;
const maxBytes = 512 * 1024;

const list = (value: unknown): unknown[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Compose files and env files referenced by one parsed Compose document. */
export function referencedFiles(document: unknown): {
  composeFiles: string[];
  envFiles: { path: string; required: boolean }[];
} {
  const root = record(document);
  const composeFiles: string[] = [];
  const envFiles: { path: string; required: boolean }[] = [];
  const text = (value: unknown): string => {
    // Interpolated or remote references cannot be reviewed ahead of time.
    if (
      typeof value !== "string" ||
      value.includes("$") ||
      /^[a-z][a-z0-9+.-]+:|@/i.test(value)
    )
      throw new Error("compose-input-unsupported");
    return value;
  };
  const env = (value: unknown) => {
    const entry = record(value);
    envFiles.push(
      typeof value === "string"
        ? { path: text(value), required: true }
        : { path: text(entry.path), required: entry.required !== false },
    );
  };
  for (const item of list(root.include)) {
    if (typeof item === "string") composeFiles.push(text(item));
    else {
      const entry = record(item);
      for (const path of list(entry.path)) composeFiles.push(text(path));
      for (const path of list(entry.env_file)) env(path);
    }
  }
  for (const service of Object.values(record(root.services))) {
    const spec = record(service);
    const file = record(spec.extends).file;
    if (file !== undefined) composeFiles.push(text(file));
    for (const path of list(spec.env_file)) env(path);
  }
  return { composeFiles, envFiles };
}

/**
 * Follows `include` and `extends` from the declared Compose file. Everything
 * must stay inside the workspace.
 */
export async function composeInputs(
  base: string,
  file: string,
): Promise<ComposeInput[]> {
  const found = new Map<string, ComposeInput>();
  const queue = [file];
  const seen = new Set([file]);
  const add = (from: string, path: string) => {
    const absolute = resolve(base, dirname(from), path);
    const inside = relative(base, absolute);
    if (
      !inside ||
      isAbsolute(inside) ||
      inside === ".." ||
      inside.startsWith(".." + sep)
    )
      throw new Error("path-outside-workspace");
    return inside;
  };
  for (const current of queue) {
    const document = parseDocument(
      (await readBoundedFile(base, current, maxBytes)).toString("utf8"),
      // Compose allows merge keys and anchors.
      { merge: true },
    );
    if (document.errors.length) throw new Error("compose-input-unsupported");
    const references = referencedFiles(document.toJS({ maxAliasCount: 100 }));
    for (const reference of references.composeFiles) {
      const path = add(current, reference);
      if (seen.has(path)) continue;
      seen.add(path);
      queue.push(path);
      found.set(path, { path, required: true });
    }
    for (const env of references.envFiles) {
      const path = add(current, env.path);
      if (!found.has(path)) found.set(path, { path, required: env.required });
    }
    // Each included project may interpolate from its own `.env`.
    const dotenv = join(dirname(current), ".env");
    if (!found.has(dotenv))
      found.set(dotenv, { path: dotenv, required: false });
    if (found.size > maxFiles) throw new Error("evidence-budget-exceeded");
  }
  return [...found.values()].sort((a, b) => a.path.localeCompare(b.path));
}
