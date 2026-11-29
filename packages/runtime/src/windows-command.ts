import { realpath, stat } from "node:fs/promises";
import { win32 } from "node:path";

export interface WindowsExecutable {
  path: string;
  size: number;
  modified: number;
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
  const absolute = /^[a-z]:[\\/]/i.test(file);
  const bare = /^[a-z0-9_-]+(?:\.exe)?$/i.test(file);
  if ((!absolute && !bare) || (absolute && !/\.exe$/i.test(file)))
    throw new Error("windows-job-executable-required");
  const paths = absolute
    ? [file]
    : (
        Object.entries(env).find(
          ([key]) => key.toLowerCase() === "path",
        )?.[1] ?? ""
      )
        .split(";")
        .filter((dir) => /^[a-z]:[\\/]/i.test(dir))
        .slice(0, 256)
        .map((dir) =>
          win32.join(dir, /\.exe$/i.test(file) ? file : file + ".exe"),
        );
  for (const candidate of paths) {
    try {
      const path = await realpath(candidate);
      if (!/^[a-z]:[\\/]/i.test(path) || !/\.exe$/i.test(path)) continue;
      const info = await stat(path);
      if (info.isFile())
        return { path, size: info.size, modified: info.mtimeMs };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") throw error;
    }
  }
  throw new Error("windows-executable-not-found");
}
