import type { ErrorCode } from "../../contracts/src/errors";
import type { PanelAction } from "./control-panel-model";

/** VS Code's own command to manage trust for the open folder. */
export const TRUST_COMMAND = "workbench.trust.manage";

export type ErrorHelp = PanelAction | typeof TRUST_COMMAND;

/**
 * Errors with one obvious way forward. The notification offers it as a button;
 * the command asks for its own confirmations as usual.
 */
export const ERROR_HELP: Partial<Record<ErrorCode, ErrorHelp>> = {
  "workspace-trust-required": TRUST_COMMAND,
  "config-missing": "generateManifest",
  "plan-missing": "start",
  "android-sdk-missing": "doctor",
  "android-emulator-tool-missing": "doctor",
  "android-cmdline-tools-missing": "doctor",
  "android-system-image-missing": "doctor",
  "jdk-missing": "doctor",
  "gradle-jdk-not-found": "doctor",
  "android-device-not-selected": "android",
  "android-selection-changed": "android",
  "database-authentication-failed": "databaseCredentials",
  "credential-invalid": "databaseCredentials",
  "credential-corrupt": "databaseCredentials",
  "credential-binding-mismatch": "databaseCredentials",
  "compose-image-missing": "composePull",
};

export function errorHelp(code: string): ErrorHelp | undefined {
  return Object.hasOwn(ERROR_HELP, code)
    ? ERROR_HELP[code as ErrorCode]
    : undefined;
}
