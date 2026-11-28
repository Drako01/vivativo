import { createHash } from "node:crypto";
import { readFile, stat, realpath } from "node:fs/promises";
import { directory, confined } from "../../runtime/src/paths";
import type { Manifest } from "../../contracts/src/manifest";
import { dependencyOrder } from "./dag";
export async function review(
  root: string,
  manifest: Manifest,
  profile: string,
  source: string,
) {
  const order = dependencyOrder(manifest, profile);
  const hash = createHash("sha256")
    .update(await realpath(root))
    .update(profile)
    .update(source)
    .update(process.platform);
  for (const id of order) {
    const spec = manifest.services[id]!;
    const cwd = await directory(root, spec.cwd);
    hash.update(id).update(cwd).update(JSON.stringify(spec));
    // Fingerprint explicit relative script arguments. Package-script transitives are not yet covered.
    for (const arg of [spec.exec?.file ?? "", ...(spec.exec?.args ?? [])]) {
      if (!arg.startsWith("./")) continue;
      const file = await confined(root, spec.cwd + "/" + arg);
      const info = await stat(file);
      if (info.isFile()) {
        if (info.size > 1024 * 1024) throw new Error("script-too-large");
        hash.update(await readFile(file));
      }
    }
  }
  return { order, digest: hash.digest("hex") };
}
