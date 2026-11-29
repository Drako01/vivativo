// Session options for the packaged supervisor. On Windows the integration
// tests that start services need the helper produced by `pnpm build`.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { review } from "../../packages/core/src/approval";
import type { SessionOptions } from "../../packages/core/src/session";

const extensionRoot = resolve("packages/extension");
const helper = join(extensionRoot, "dist/vivativo-job-runner.exe");

export const supervisorMissing =
  process.platform === "win32" && !existsSync(helper);

export function sessionOptions(
  plan: Awaited<ReturnType<typeof review>>,
): SessionOptions {
  if (process.platform !== "win32") return {};
  return {
    windowsRuntime: {
      helper: {
        extensionRoot,
        sha256: createHash("sha256").update(readFileSync(helper)).digest("hex"),
      },
      executables: plan.windowsExecutables,
    },
  };
}
