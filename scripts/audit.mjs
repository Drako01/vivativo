// `pnpm audit:release`: fails on a licence outside the allowlist and writes the
// component inventory. Vulnerability reports stay separate (`pnpm audit`).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  disallowedLicenses,
  productionDependencies,
  sbom,
} from "./dependencies.mjs";

const manifest = JSON.parse(
  readFileSync("packages/extension/package.json", "utf8"),
);
const dependencies = productionDependencies();
const rejected = disallowedLicenses(dependencies);
if (rejected.length) {
  console.error(
    "Licences that need review:\n" +
      rejected
        .map((item) => `${item.name} ${item.version}: ${item.license}`)
        .join("\n"),
  );
  process.exit(1);
}
mkdirSync("reports", { recursive: true });
writeFileSync(
  "reports/sbom.cdx.json",
  JSON.stringify(sbom(dependencies, manifest), null, 2) + "\n",
);
console.log(
  `${dependencies.length} production components, all under allowed licences.`,
);
