// Records and checks the SHA-256 of the one VSIX that gets published.
// Usage: node scripts/vsix-checksum.mjs write|check <file.vsix>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";

const [mode, file] = process.argv.slice(2);
if (!["write", "check"].includes(mode) || !file)
  throw new Error("Usage: node scripts/vsix-checksum.mjs write|check <file>");
const digest = createHash("sha256").update(readFileSync(file)).digest("hex");
const record = `${file}.sha256`;
if (mode === "write") writeFileSync(record, `${digest}  ${basename(file)}\n`);
else if (readFileSync(record, "utf8").split(" ")[0] !== digest)
  throw new Error(`${basename(file)} is not the file that was verified`);
console.log(`${digest}  ${basename(file)}`);
