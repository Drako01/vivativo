import { realpath, stat } from "node:fs/promises";
import { resolve, relative, isAbsolute, sep } from "node:path";
export async function confined(root: string, path: string): Promise<string> {
  const base = await realpath(root);
  if (isAbsolute(path)) throw new Error("absolute-path-denied");
  const target = await realpath(resolve(base, path));
  const rel = relative(base, target);
  if (rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel))
    throw new Error("path-escape");
  return target;
}
export async function directory(root: string, path: string): Promise<string> {
  const target = await confined(root, path);
  if (!(await stat(target)).isDirectory()) throw new Error("cwd-not-directory");
  return target;
}
