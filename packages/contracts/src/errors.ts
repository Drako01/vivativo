// The single catalog of error codes. Code throws an Error whose message is a code;
// the catalog gives each code a category, an explanation and a next step. Messages
// never include runtime values, so they are safe to show and to export.

export type ErrorCategory =
  | "workspace"
  | "trust"
  | "configuration"
  | "approval"
  | "sdk"
  | "device"
  | "boot"
  | "build"
  | "install"
  | "crash"
  | "stream"
  | "database"
  | "process"
  | "internal";

interface Problem {
  category: ErrorCategory;
  message: string;
  action: string;
  codes: readonly string[];
}

const problem = <const C extends readonly string[]>(
  category: ErrorCategory,
  message: string,
  action: string,
  codes: C,
) => ({ category, message, action, codes }) satisfies Problem;

export const PROBLEMS = [
  problem(
    "workspace",
    "A local desktop workspace is required.",
    "Open a local folder in desktop VS Code and try again.",
    ["workspace-missing", "workspace-not-local"],
  ),
  problem(
    "trust",
    "This action needs Workspace Trust.",
    "Review the folder, then trust the workspace.",
    ["workspace-trust-required"],
  ),
  problem(
    "configuration",
    "No Vivativo configuration was found.",
    "Use Create configuration, review the draft and save it as vivativo.yaml.",
    ["config-missing"],
  ),
  problem(
    "configuration",
    "The Vivativo configuration is not valid.",
    "Check the file against the documented format; the output channel has the detail.",
    [
      "config-invalid",
      "config-too-large",
      "default-profile-missing",
      "unknown-profile",
      "unknown-profile-service",
      "unknown-dependency",
      "duplicate-profile-service",
      "dependency-outside-profile",
      "dependency-cycle",
      "completed-requires-job",
      "healthy-requires-probe",
      "attach-requires-probe",
      "job-requires-process",
      "missing-command",
      "command-probe-requires-cwd",
      "adapter-not-implemented",
      "compose-service-invalid",
      "scheduler-order-invalid",
    ],
  ),
  problem(
    "configuration",
    "A path or command in the workspace is not allowed.",
    "Use relative paths inside the workspace and executables without a shell.",
    [
      "path-outside-workspace",
      "path-escape",
      "absolute-path-denied",
      "cwd-not-directory",
      "invalid-command",
      "windows-batch-runner-not-supported",
      "windows-job-executable-required",
      "windows-executable-not-found",
      "invalid-package-metadata",
      "no-unambiguous-development-scripts",
    ],
  ),
  problem(
    "approval",
    "The workspace changed after you approved the plan.",
    "Stop the workspace, review the plan again and approve it.",
    [
      "plan-changed",
      "plan-missing",
      "windows-executable-changed",
      "evidence-file-changed",
      "invalid-evidence-file",
      "evidence-budget-exceeded",
      "reload-plan-changed",
      "gradle-plan-changed",
    ],
  ),
  problem(
    "configuration",
    "Automatic reload is off.",
    "Start the project and turn on automatic reload first.",
    ["reload-not-active"],
  ),
  problem(
    "approval",
    "This step was not approved.",
    "Run it again and confirm the dialog.",
    ["migration-not-approved", "input-not-authorized"],
  ),
  problem(
    "workspace",
    "Another operation is still running.",
    "Wait for it to finish or use Stop.",
    [
      "operation-in-progress",
      "session-already-active",
      "android-operation-in-progress",
      "android-preview-busy",
      "android-navigation-in-progress",
      "avd-operation-in-progress",
      "avd-boot-in-progress",
      "avd-cancelled",
      "live-preview-in-progress",
      "preview-ack-already-pending",
      "gradle-build-in-progress",
      "managed-emulator-already-active",
      "manual-restart-needs-reload-paused",
      "restart-not-allowed",
    ],
  ),
  problem(
    "sdk",
    "A required Android SDK tool was not found.",
    "Use Check my computer and install the missing component with Android Studio's SDK Manager.",
    [
      "android-sdk-missing",
      "android-emulator-tool-missing",
      "android-cmdline-tools-missing",
      "android-system-image-missing",
      "adb-not-found",
      "adb-permission-denied",
      "sdk-image-budget-exceeded",
    ],
  ),
  problem(
    "sdk",
    "No suitable JDK was found.",
    "Set JAVA_HOME or org.gradle.java.home to a JDK, then use Check my computer.",
    ["jdk-missing", "gradle-jdk-not-found"],
  ),
  problem(
    "sdk",
    "The Android SDK changed during the operation.",
    "Select the emulator again.",
    ["android-sdk-changed"],
  ),
  problem(
    "device",
    "No emulator is selected for this workspace.",
    "Use Choose emulator and try again.",
    ["android-device-not-selected", "android-selection-changed"],
  ),
  problem(
    "device",
    "The approved emulator is not available.",
    "Check that it is still running and select it again.",
    [
      "approved-device-not-available",
      "adb-command-failed",
      "adb-inventory-budget-exceeded",
      "navigation-emulator-required",
      "navigation-action-invalid",
      "scrcpy-emulator-required",
    ],
  ),
  problem(
    "device",
    "The emulator screenshot could not be saved or read.",
    "Check that the emulator is awake and has free storage, then try again.",
    [
      "android-screenshot-failed",
      "android-screenshot-invalid",
      "android-screenshot-dimensions",
      "android-screenshot-exists",
    ],
  ),
  problem(
    "boot",
    "The emulator did not finish booting.",
    "Use Check my computer, check hardware acceleration and free disk space, and start it again.",
    [
      "android-boot-timeout",
      "emulator-exited-before-boot",
      "emulator-spawn-failed",
      "emulator-identity-conflict",
    ],
  ),
  problem(
    "boot",
    "Hardware acceleration for the emulator is not available.",
    "Enable virtualization in the BIOS and install the hypervisor that the emulator documentation lists for your system.",
    ["emulator-acceleration-missing"],
  ),
  problem(
    "boot",
    "That emulator, serial or port is already in use.",
    "Choose another console port or use the emulator that is running.",
    [
      "emulator-port-conflict",
      "avd-or-serial-already-active",
      "invalid-emulator-console-port",
    ],
  ),
  problem(
    "boot",
    "The virtual device could not be listed or created.",
    "Check the name, the installed system image and the command-line tools.",
    [
      "invalid-avd-name",
      "invalid-device-profile",
      "avd-not-installed",
      "avd-already-exists",
      "avd-creation-unverified",
      "avd-inventory-failed",
      "avdmanager-failed",
    ],
  ),
  problem(
    "build",
    "The Android build failed.",
    "Read the Gradle output in the Vivativo channel and fix the first error.",
    ["gradle-build-failed", "build-failed"],
  ),
  problem(
    "build",
    "The Gradle build cannot be prepared.",
    "Check the Gradle project, its wrapper and the assemble task name.",
    [
      "gradle-settings-not-found",
      "gradle-task-not-allowed",
      "gradle-windows-process-ownership-pending",
      "reload-debug-task-required",
      "reload-artifact-variant-mismatch",
      "reload-module-path-invalid",
      "reload-module-list-invalid",
      "reload-module-never-watched",
      "reload-module-duplicate",
      "reload-module-build-not-found",
      "reload-module-alias-denied",
      "reload-queue-budget-exceeded",
    ],
  ),
  problem(
    "install",
    "The application package could not be installed.",
    "Build a debug APK for the emulator ABI and API level; uninstall a conflicting version yourself if needed.",
    [
      "apk-not-found",
      "apk-install-failed",
      "apk-metadata-changed",
      "apk-catalog-budget-exceeded",
      "split-apk-not-supported",
      "invalid-apk-output-name",
    ],
  ),
  problem(
    "install",
    "The installed application was signed with a different key.",
    "Uninstall that application yourself if you can lose its data, or sign the build with the same key.",
    ["apk-install-signature-mismatch"],
  ),
  problem(
    "install",
    "The emulator has a newer version of the application.",
    "Raise the version code, or uninstall the newer version yourself if you can lose its data.",
    ["apk-install-downgrade"],
  ),
  problem(
    "install",
    "The emulator does not have enough free storage.",
    "Free space on the emulator or create a device with more storage.",
    ["apk-install-no-space"],
  ),
  problem(
    "install",
    "The package does not match the emulator.",
    "Build for the emulator ABI and a supported Android API level.",
    ["apk-install-abi-mismatch", "apk-install-sdk-mismatch"],
  ),
  problem(
    "install",
    "The package is not signed.",
    "Build a debug variant, which Gradle signs automatically.",
    ["apk-install-unsigned"],
  ),
  problem(
    "crash",
    "The application crashed when it started.",
    "Read the stack trace in the Vivativo output channel and fix the first cause.",
    ["android-app-crashed"],
  ),
  problem(
    "crash",
    "The application did not stay in the foreground.",
    "Capture the application logs to find the crash.",
    [
      "activity-not-resolved",
      "activity-launch-failed",
      "android-foreground-timeout",
      "android-app-pid-unavailable",
      "android-app-pid-changed",
      "android-invalid-application-id",
    ],
  ),
  problem(
    "stream",
    "The scrcpy server file is not the supported version.",
    "Download the scrcpy 5.0.1 server from the official release and select it.",
    ["scrcpy-server-integrity-mismatch", "scrcpy-remote-integrity-mismatch"],
  ),
  problem(
    "stream",
    "The selected program is not a scrcpy client.",
    "Select the scrcpy executable from your own installation.",
    ["external-viewer-invalid"],
  ),
  problem(
    "stream",
    "The live screen lost its connection.",
    "Check the emulator and start Live screen again.",
    [
      "scrcpy-video-ended",
      "scrcpy-video-idle-timeout",
      "scrcpy-video-not-started",
      "scrcpy-server-exited",
      "scrcpy-session-closed",
      "scrcpy-handshake-missing",
      "scrcpy-invalid-dummy-byte",
      "scrcpy-control-disconnected",
      "scrcpy-control-unavailable",
      "scrcpy-control-write-failed",
      "scrcpy-socket-not-ready",
      "scrcpy-adb-protocol",
      "scrcpy-invalid-session",
      "scrcpy-server-plan-invalid",
      "scrcpy-duration-not-allowed",
      "scrcpy-custom-adb-server-not-supported",
      "preview-input-failed",
    ],
  ),
  problem(
    "stream",
    "The live screen cleanup could not be confirmed.",
    "Check /data/local/tmp on the emulator before retrying.",
    ["scrcpy-session-cleanup-unconfirmed", "scrcpy-remote-ownership-uncertain"],
  ),
  problem(
    "stream",
    "The video or input data could not be processed.",
    "Start a new session; if it repeats, use the snapshot or an external viewer.",
    [
      "preview-decoder-unavailable",
      "preview-delivery-failed",
      "preview-key-invalid",
      "preview-text-invalid",
      "preview-nonce-invalid",
      "report-nonce-invalid",
      "snapshot-nonce-invalid",
      "panel-nonce-invalid",
      "decoder-h264-sps-missing",
      "decoder-generation-invalid",
      "decoder-timestamp-missing",
      "decoder-timestamp-out-of-range",
      "decoder-config-budget-exceeded",
      "decoder-codec-changed",
      "gesture-frame-invalid",
      "gesture-packet-invalid",
      "stream-metric-clock-invalid",
      "stream-metric-unexpected-ack",
    ],
  ),
  problem(
    "database",
    "The database rejected the stored credential or database name.",
    "Open Database passwords and check the user, password, database and permissions.",
    [
      "database-authentication-failed",
      "database-authentication-method-rejected",
      "database-permission-denied",
      "database-not-found",
      "database-username-required",
    ],
  ),
  problem(
    "database",
    "The database did not become ready.",
    "Check that it is running on the approved port and speaks the expected protocol.",
    [
      "database-readiness-timeout",
      "database-protocol-unexpected",
      "database-authenticated-health-not-supported",
    ],
  ),
  problem(
    "database",
    "The database structure could not be read.",
    "Check that the database is running and that the user may read its catalog.",
    ["database-inspection-failed", "sqlite-schema-unreadable"],
  ),
  problem(
    "database",
    "The stored credential cannot be used.",
    "Save the credential again for this service.",
    [
      "credential-invalid",
      "credential-corrupt",
      "credential-binding-mismatch",
      "credential-service-invalid",
    ],
  ),
  problem(
    "process",
    "The Compose service image is not on this computer.",
    "Use Download Docker image to review the name and download it.",
    ["compose-image-missing"],
  ),
  problem(
    "configuration",
    "The Compose file refers to something that cannot be reviewed.",
    "Use literal local paths inside the workspace for include, extends and env_file.",
    ["compose-input-unsupported"],
  ),
  problem(
    "process",
    "Docker Compose could not complete the request.",
    "Check that the local Docker engine is running and that the image already exists.",
    [
      "compose-up-failed",
      "docker-command-failed",
      "compose-remote-engine-denied",
    ],
  ),
  problem(
    "process",
    "A required port is already in use.",
    "Stop the program using it or change the port; Vivativo never stops it for you.",
    ["port-conflict", "port-inspection-failed", "port-inspection-timeout"],
  ),
  problem(
    "process",
    "A service process failed or did not become ready.",
    "Read the service log, fix the first error and start again.",
    ["process-exit", "job-failed", "readiness-timeout", "dependency-missing"],
  ),
  problem(
    "process",
    "Safe process control is not available on this system.",
    "Use Windows x64 with the packaged helper, or Linux or macOS.",
    [
      "windows-job-helper-unavailable",
      "windows-job-helper-integrity",
      "windows-job-host-required",
      "windows-job-cleanup-unconfirmed",
    ],
  ),
] as const;

export type ErrorCode = (typeof PROBLEMS)[number]["codes"][number];

const byCode = new Map<string, Problem>(
  PROBLEMS.flatMap((entry: Problem) =>
    entry.codes.map((code) => [code, entry] as const),
  ),
);

const unexpected: Problem = {
  category: "internal",
  message: "An unexpected error occurred.",
  action: "Read the Vivativo output channel and export diagnostics.",
  codes: [],
};

export interface ErrorDescription {
  code: string;
  category: ErrorCategory;
  message: string;
  action: string;
}

/**
 * Describes any thrown value. Codes may carry a `: name` suffix. The result has
 * no runtime values: unknown errors become `unexpected-error`.
 */
export function describeError(error: unknown): ErrorDescription {
  const text = error instanceof Error ? error.message : String(error);
  const prefix = text.split(":", 1)[0]!;
  // The framer reports many low-level protocol reasons under one prefix.
  const code = prefix.startsWith("video-")
    ? "decoder-config-budget-exceeded"
    : prefix;
  const found = byCode.get(code);
  const { category, message, action } = found ?? unexpected;
  return {
    code: found ? prefix : "unexpected-error",
    category,
    message,
    action,
  };
}
