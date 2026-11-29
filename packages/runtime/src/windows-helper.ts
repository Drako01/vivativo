import { createHash } from "node:crypto";
import { isAbsolute } from "node:path";
import { readBoundedFile } from "./bounded-file";
import { confined } from "./paths";

export interface WindowsHelper {
  extensionRoot: string;
  sha256: string;
}

const helperPath = "dist/vivativo-job-runner.exe";

export async function verifyWindowsHelper(
  helper: WindowsHelper,
): Promise<string> {
  if (
    !isAbsolute(helper.extensionRoot) ||
    !/^[a-f0-9]{64}$/.test(helper.sha256)
  )
    throw new Error("windows-job-helper-unavailable");
  const target = await confined(helper.extensionRoot, helperPath);
  const bytes = await readBoundedFile(
    helper.extensionRoot,
    helperPath,
    1024 * 1024,
  );
  if (
    bytes.length < 2 ||
    bytes[0] !== 0x4d ||
    bytes[1] !== 0x5a ||
    createHash("sha256").update(bytes).digest("hex") !== helper.sha256 ||
    (await confined(helper.extensionRoot, helperPath)) !== target
  )
    throw new Error("windows-job-helper-integrity");
  return target;
}
