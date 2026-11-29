import { lstat, opendir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import { directory, confined } from "../../runtime/src/paths";
import { parseSystemImages, type SystemImage } from "./images";
import { readProperty } from "./properties";

export interface InstalledImage extends SystemImage {
  revision: string;
}

export async function installedSystemImages(
  sdk: string,
  signal: AbortSignal,
): Promise<InstalledImage[]> {
  signal.throwIfAborted();
  const root = await realpath(sdk);
  let budget = 2048;
  const subdirs = async (path: string, pattern: RegExp) => {
    signal.throwIfAborted();
    const found: string[] = [];
    try {
      const stat = await lstat(join(root, path));
      if (!stat.isDirectory() || stat.isSymbolicLink()) return found;
      const handle = await opendir(await directory(root, path));
      for await (const entry of handle) {
        signal.throwIfAborted();
        if (--budget < 0) throw new Error("sdk-image-budget-exceeded");
        if (entry.isDirectory() && pattern.test(entry.name))
          found.push(entry.name);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    return found.sort();
  };
  const results: InstalledImage[] = [];
  for (const api of await subdirs(
    "system-images",
    /^android-\d{1,3}(?:\.\d{1,2})?$/,
  )) {
    const apiPath = join("system-images", api);
    const tags = await subdirs(
      apiPath,
      /^(default|google_apis|google_apis_playstore)$/,
    );
    for (const tag of tags) {
      const tagPath = join(apiPath, tag);
      for (const abi of await subdirs(tagPath, /^(x86_64|arm64-v8a|x86)$/)) {
        signal.throwIfAborted();
        const packageId = ["system-images", api, tag, abi].join(";");
        const image = parseSystemImages(packageId)[0];
        if (!image || image.api < 1) continue;
        const path = join(tagPath, abi);
        try {
          const metadata = join(path, "source.properties");
          const payload = join(path, "system.img");
          const metaStat = await lstat(join(root, metadata));
          const imgStat = await lstat(join(root, payload));
          if (
            !metaStat.isFile() ||
            metaStat.isSymbolicLink() ||
            !imgStat.isFile() ||
            imgStat.isSymbolicLink() ||
            imgStat.size < 1
          )
            continue;
          await confined(root, payload);
          const data = await readBoundedFile(root, metadata, 65536);
          const source = data.toString("utf8");
          // Minor SDK releases such as 37.0 are declared with the same text.
          const version = api.slice("android-".length);
          const revision = readProperty(source, "Pkg.Revision");
          if (
            readProperty(source, "AndroidVersion.ApiLevel") !== version ||
            readProperty(source, "SystemImage.TagId") !== tag ||
            readProperty(source, "SystemImage.Abi") !== abi ||
            !revision ||
            !/^\d+(?:\.\d+){0,3}$/.test(revision)
          )
            continue;
          results.push({ ...image, revision });
        } catch (error) {
          signal.throwIfAborted();
          if ((error as NodeJS.ErrnoException).code === "EACCES") throw error;
          // Partial or inconsistent packages are not installed-image evidence.
        }
      }
    }
  }
  signal.throwIfAborted();
  return results.sort(
    (a, b) => b.api - a.api || a.packageId.localeCompare(b.packageId),
  );
}
