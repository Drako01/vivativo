import { realpath, stat } from "node:fs/promises";
import { win32 } from "node:path";
import { resolveShim } from "./windows-shim";

interface FileIdentity {
  path: string;
  size: number;
  modified: number;
}

export interface WindowsExecutable extends FileIdentity {
  /** For a Node launcher: `path` is node.exe and this is its first argument. */
  script?: FileIdentity;
}

const drive = /^[a-z]:[\\/]/i;

async function identity(candidate: string): Promise<FileIdentity | undefined> {
  try {
    const path = await realpath(candidate);
    if (!drive.test(path)) return undefined;
    const info = await stat(path);
    return info.isFile()
      ? { path, size: info.size, modified: info.mtimeMs }
      : undefined;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT" && code !== "ENOTDIR") throw error;
    return undefined;
  }
}

function searchPath(env: NodeJS.ProcessEnv): string[] {
  return (
    Object.entries(env).find(([key]) => key.toLowerCase() === "path")?.[1] ?? ""
  )
    .split(";")
    .filter((dir) => drive.test(dir))
    .slice(0, 256);
}

async function nodeFor(
  shim: string,
  env: NodeJS.ProcessEnv,
): Promise<FileIdentity | undefined> {
  // Same order as the launcher: a node.exe beside it, then the search path.
  for (const dir of [win32.dirname(shim), ...searchPath(env)]) {
    const found = await identity(win32.join(dir, "node.exe"));
    if (found) return found;
  }
  return undefined;
}

/** The arguments to pass to `target.path` for a reviewed command. */
export function launchArguments(
  target: WindowsExecutable,
  args: string[],
): string[] {
  return target.script ? [target.script.path, ...args] : args;
}

export async function resolveWindowsExecutable(
  file: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<WindowsExecutable> {
  if (process.platform !== "win32")
    throw new Error("windows-job-host-required");
  if (/\.(?:cmd|bat)$/i.test(file))
    throw new Error("windows-batch-runner-not-supported");
  if (!file || file.includes("\0")) throw new Error("invalid-command");
  const absolute = drive.test(file);
  const bare = /^[a-z0-9_-]+(?:\.exe)?$/i.test(file);
  if ((!absolute && !bare) || (absolute && !/\.exe$/i.test(file)))
    throw new Error("windows-job-executable-required");
  const exe = /\.exe$/i.test(file);
  for (const dir of absolute ? [""] : searchPath(env)) {
    const candidate = absolute ? file : win32.join(dir, file);
    const found = await identity(exe ? candidate : candidate + ".exe");
    if (found && /\.exe$/i.test(found.path)) return found;
    if (exe || absolute) continue;
    const shim = candidate + ".cmd";
    if (!(await identity(shim))) continue;
    // The first launcher on the search path decides; never skip to another.
    const script = await resolveShim(shim);
    const target = script ? await identity(script) : undefined;
    const node = target ? await nodeFor(shim, env) : undefined;
    if (!target || !node) throw new Error("windows-batch-runner-not-supported");
    return { ...node, script: target };
  }
  throw new Error("windows-executable-not-found");
}
