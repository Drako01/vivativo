import { execFile } from "node:child_process";
import type { DeviceIdentity } from "./adb";
import type { ErrorCode } from "../../contracts/src/errors";

const reasons: [RegExp, ErrorCode][] = [
  [
    /INSTALL_FAILED_UPDATE_INCOMPATIBLE|INSTALL_PARSE_FAILED_INCONSISTENT_CERTIFICATES/,
    "apk-install-signature-mismatch",
  ],
  [/INSTALL_FAILED_VERSION_DOWNGRADE/, "apk-install-downgrade"],
  [/INSTALL_FAILED_INSUFFICIENT_STORAGE/, "apk-install-no-space"],
  [/INSTALL_FAILED_NO_MATCHING_ABIS/, "apk-install-abi-mismatch"],
  [/INSTALL_FAILED_(?:OLDER|NEWER)_SDK/, "apk-install-sdk-mismatch"],
  [/INSTALL_PARSE_FAILED_NO_CERTIFICATES/, "apk-install-unsigned"],
];

/** The catalog code for the reason Android's package manager reported. */
export function installFailure(output: string): ErrorCode {
  return (
    reasons.find(([pattern]) => pattern.test(output))?.[1] ??
    "apk-install-failed"
  );
}

/**
 * `adb install -r`: keeps application data and never uninstalls or allows a
 * downgrade to work around a rejection.
 */
export function installApk(
  adb: string,
  identity: DeviceIdentity,
  apk: string,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    execFile(
      adb,
      ["-s", identity.serial, "install", "-r", apk],
      {
        signal,
        timeout: 120000,
        windowsHide: true,
        maxBuffer: 256 * 1024,
        encoding: "utf8",
        shell: false,
      },
      (error, stdout, stderr) => {
        if (signal.aborted) return reject(signal.reason);
        if (!error && /^Success\r?$/m.test(stdout)) return resolve();
        // Only the fixed code leaves this function, not the tool output.
        reject(new Error(installFailure(stdout + "\n" + stderr)));
      },
    );
  });
}
