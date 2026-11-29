// Generates the editor schema from the runtime schema, the single definition
// of the manifest. Run `pnpm build:schema` after changing the contract.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import prettier from "prettier";
import { manifestJsonSchema } from "../packages/contracts/src/manifest-json-schema";

const target = "packages/extension/schemas/vivativo.schema.json";

async function main() {
  await mkdir(dirname(target), { recursive: true });
  await writeFile(
    target,
    await prettier.format(JSON.stringify(manifestJsonSchema()), {
      parser: "json",
    }),
  );
}

void main();
