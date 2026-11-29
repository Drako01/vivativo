import { z } from "zod";
import { manifestSchema } from "./manifest";

/**
 * The editor view of the manifest. Rules between fields and services are not
 * expressible here and stay in `parseManifest`.
 */
export function manifestJsonSchema() {
  return {
    ...z.toJSONSchema(manifestSchema, {
      io: "input",
      unrepresentable: "any",
    }),
    title: "Vivativo workspace",
  };
}
