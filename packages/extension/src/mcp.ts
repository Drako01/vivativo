// MCP server of Vivativo: the Android setup diagnosis and the device inventory, offered as read-only tools to Lola
// (ArmotuSitio IDE) and any MCP client. Starting emulators or installing apps stays in the Control Panel for now.
import {
  defineServer,
  defineTool,
  serveStdio,
  ToolError,
  type ServerDefinition,
} from "@armotusitio/mcp-kit";
import { listInstalledAvds } from "../../adapter-android/src/avds";
import { inventory } from "../../adapter-android/src/adb";
import { discoverSdk } from "../../adapter-android/src/discovery";
import { androidDoctor } from "../../adapter-android/src/doctor";

/** The extension's version, set by scripts/build.mjs from packages/extension/package.json. */
declare const __VIVATIVO_VERSION__: string;

const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
const noInput = {
  type: "object" as const,
  properties: {},
  additionalProperties: false as const,
};

const server = defineServer({
  name: "vivativo",
  version: __VIVATIVO_VERSION__,
  // Widened until @armotusitio/mcp-kit 0.1.2, which types tool outputs for TypeScript 6 (exactOptionalPropertyTypes).
  tools: [
    defineTool<Record<string, never>, Record<string, unknown>>({
      name: "vivativo_check_android_setup",
      description:
        "Checks the local Android toolchain for the project (SDK, emulator, command-line tools, JDK, virtualization, Gradle) and returns each check with its status and the problem code.",
      annotations: readOnly,
      inputSchema: noInput,
      timeoutMs: 2 * 60_000,
      run: async (_input, context) => {
        // The IDE starts extension servers only in a trusted folder, so the SDK tools may run.
        const checks = await androidDoctor(
          context.root,
          { runTools: true },
          context.signal,
        );
        const problems = checks.filter((check) => check.status === "problem");
        const summary = [
          problems.length
            ? `${problems.length} problem(s) in the Android setup.`
            : "The Android setup is ready.",
          ...checks.map(
            (check) =>
              `- ${check.id}: ${check.status}${check.code ? ` (${check.code})` : ""}${check.detail ? ` ${check.detail}` : ""}`,
          ),
        ].join("\n");
        return { summary, data: { checks } };
      },
    }),
    defineTool<Record<string, never>, Record<string, unknown>>({
      name: "vivativo_list_devices",
      description:
        "Lists the connected Android devices and running emulators (serial, state, model, AVD) and the installed emulator images (AVDs) that can be started.",
      annotations: readOnly,
      inputSchema: noInput,
      timeoutMs: 60_000,
      run: async (_input, context) => {
        const tools = await discoverSdk(context.root);
        if (!tools) {
          throw new ToolError(
            "EXT_VIVATIVO_SDK_NOT_FOUND",
            "The Android SDK was not found. Set ANDROID_HOME or sdk.dir in local.properties, or run vivativo_check_android_setup.",
          );
        }
        const devices = await inventory(tools.adb, context.signal);
        const avds = tools.emulator
          ? await listInstalledAvds(tools.emulator, context.signal)
          : [];
        const summary = [
          `${devices.length} device(s) connected; ${avds.length} emulator image(s) installed.`,
          ...devices.map(
            (device) =>
              `- ${device.serial} ${device.state}${device.avd ? ` (AVD ${device.avd})` : ""}`,
          ),
          ...avds.map((avd) => `- AVD available: ${avd}`),
        ].join("\n");
        return { summary, data: { devices, avds } };
      },
    }),
  ] as unknown as ServerDefinition["tools"],
});

export default server;

if (process.argv[2] === "mcp") void serveStdio(server);
