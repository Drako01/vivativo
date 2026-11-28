import { realpath, stat } from "node:fs/promises";
import { basename, dirname, relative, resolve } from "node:path";
import { z } from "zod";
import { confined } from "../../runtime/src/paths";
import { readBoundedFile } from "../../runtime/src/bounded-file";

const metadata = z.object({
  applicationId: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/),
  variantName: z.string().min(1).max(128),
  elements: z
    .array(
      z.object({
        outputFile: z.string().min(1).max(255),
        filters: z.array(z.unknown()).default([]),
      }),
    )
    .min(1),
});
export async function resolveApk(root: string, metadataPath: string) {
  const base = await realpath(root);
  const path = await confined(base, metadataPath);
  const contents = await readBoundedFile(base, metadataPath, 128 * 1024);
  const data = metadata.parse(JSON.parse(contents.toString("utf8")));
  if (data.elements.length !== 1 || data.elements[0]?.filters.length)
    throw new Error("split-apk-not-supported");
  const element = data.elements[0]!;
  if (
    basename(element.outputFile) !== element.outputFile ||
    /[\\/:]/.test(element.outputFile)
  )
    throw new Error("invalid-apk-output-name");
  const apk = await confined(
    base,
    relative(base, resolve(dirname(path), element.outputFile)),
  );
  if (!apk.endsWith(".apk") || !(await stat(apk)).isFile())
    throw new Error("apk-not-found");
  return { apk, applicationId: data.applicationId, variant: data.variantName };
}
