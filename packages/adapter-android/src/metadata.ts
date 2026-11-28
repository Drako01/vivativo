import { readFile, stat } from "node:fs/promises";
import { dirname, relative, resolve } from "node:path";
import { z } from "zod";
import { confined } from "../../runtime/src/paths";

const metadata = z.object({
  applicationId: z
    .string()
    .regex(/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/),
  variantName: z.string().min(1),
  elements: z
    .array(
      z.object({
        outputFile: z.string().min(1),
        filters: z.array(z.unknown()).default([]),
      }),
    )
    .min(1),
});
export async function resolveApk(root: string, metadataPath: string) {
  const path = await confined(root, metadataPath);
  if ((await stat(path)).size > 128 * 1024)
    throw new Error("apk-metadata-too-large");
  const data = metadata.parse(JSON.parse(await readFile(path, "utf8")));
  if (data.elements.length !== 1 || data.elements[0]?.filters.length)
    throw new Error("split-apk-not-supported");
  const element = data.elements[0]!;
  const apk = await confined(
    root,
    relative(root, resolve(dirname(path), element.outputFile)),
  );
  if (!apk.endsWith(".apk") || !(await stat(apk)).isFile())
    throw new Error("apk-not-found");
  return { apk, applicationId: data.applicationId, variant: data.variantName };
}
