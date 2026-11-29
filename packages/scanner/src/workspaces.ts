import { createHash } from "node:crypto";
import { basename } from "node:path";

export interface WorkspaceIdentity {
  /** Stable for the folder's canonical path. */
  id: string;
  /** Short name, made unique among the open folders. */
  label: string;
  path: string;
}

export function workspaceId(path: string): string {
  const normalized = process.platform === "win32" ? path.toLowerCase() : path;
  return createHash("sha256").update(normalized).digest("hex").slice(0, 12);
}

/** Folders with the same name get a suffix from their identity. */
export function workspaceIdentities(paths: string[]): WorkspaceIdentity[] {
  const names = paths.map((path) => basename(path));
  return paths.map((path, index) => {
    const id = workspaceId(path);
    const name = names[index]!;
    const repeated =
      names.filter((other) => other.toLowerCase() === name.toLowerCase())
        .length > 1;
    return { id, path, label: repeated ? `${name} (${id.slice(0, 4)})` : name };
  });
}

/** Names a service so that equal names in two folders stay distinct. */
export function serviceKey(
  workspace: WorkspaceIdentity,
  service: string,
): string {
  return `${workspace.label}/${service}`;
}
