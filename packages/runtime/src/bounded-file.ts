import { lstat, open } from "node:fs/promises";
import { confined } from "./paths";

export async function readBoundedFile(
  root: string,
  path: string,
  limit: number,
): Promise<Buffer> {
  const resolved = await confined(root, path);
  const expected = await lstat(resolved);
  if (!expected.isFile() || expected.size > limit)
    throw new Error("invalid-evidence-file");
  const handle = await open(resolved, "r");
  try {
    const before = await handle.stat();
    if (
      !before.isFile() ||
      before.dev !== expected.dev ||
      before.ino !== expected.ino ||
      before.size > limit
    )
      throw new Error("evidence-file-changed");
    const buffer = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(
        buffer,
        offset,
        buffer.length - offset,
        offset,
      );
      if (!bytesRead) break;
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (
      offset !== before.size ||
      after.size !== before.size ||
      after.mtimeMs !== before.mtimeMs ||
      after.ctimeMs !== before.ctimeMs ||
      (await confined(root, path)) !== resolved
    )
      throw new Error("evidence-file-changed");
    return buffer.subarray(0, offset);
  } finally {
    await handle.close();
  }
}
