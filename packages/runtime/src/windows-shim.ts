// Reads which JavaScript file a Node launcher (.cmd) would run, so it can be
// started with node.exe directly. cmd.exe is never involved.
import { readFile, stat } from "node:fs/promises";
import { win32 } from "node:path";

const maxShimBytes = 16 * 1024;
// npm's own launcher picks its entry point through variables.
const bundledNpm: Record<string, string> = {
  npm: "node_modules\\npm\\bin\\npm-cli.js",
  npx: "node_modules\\npm\\bin\\npx-cli.js",
};

/**
 * The script that npm's `cmd-shim` format and corepack launchers pass to Node:
 * the single quoted path next to the launcher that is followed by `%*`.
 */
export function shimTarget(contents: string): string | undefined {
  const targets = new Set(
    [...contents.matchAll(/"%(?:~dp0|dp0%)\\?([^"%*?<>|\r\n]+)"[ \t]+%\*/g)]
      .map((match) => match[1]!)
      .filter((target) => /(?:\.(?:c|m)?js|\\[^\\.]+)$/i.test(target)),
  );
  return targets.size === 1 ? [...targets][0] : undefined;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ENOTDIR") return false;
    throw error;
  }
}

/** Absolute path of the script behind a launcher, or undefined if unknown. */
export async function resolveShim(shim: string): Promise<string | undefined> {
  const name = win32.basename(shim, win32.extname(shim)).toLowerCase();
  const folder = win32.dirname(shim);
  let relative = bundledNpm[name];
  if (!relative) {
    if ((await stat(shim)).size > maxShimBytes) return undefined;
    relative = shimTarget(await readFile(shim, "utf8"));
  }
  if (!relative) return undefined;
  const target = win32.resolve(folder, relative);
  return (await isFile(target)) ? target : undefined;
}
