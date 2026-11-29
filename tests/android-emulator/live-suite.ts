// Runs the product's Live View against a booted emulator inside VS Code.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { showLivePreview } from "../../packages/extension/src/live-preview";
import type { StreamReport } from "../../packages/device-bridge/src/stream-metrics";

export async function run(): Promise<void> {
  const server = await readFile(process.env.VIVATIVO_SCRCPY_SERVER!);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let metrics: StreamReport | undefined;
  try {
    // A decoder failure or an unacknowledged frame rejects this call.
    await showLivePreview(
      process.env.VIVATIVO_ADB!,
      {
        avd: process.env.VIVATIVO_AVD!,
        serial: process.env.VIVATIVO_SERIAL!,
      },
      server,
      controller,
      () => {},
      (report) => {
        metrics = report;
      },
    );
  } finally {
    clearTimeout(timer);
  }
  assert.ok(metrics && metrics.acknowledgedFrames > 10, "too few frames");
  console.log("Vivativo live view metrics: " + JSON.stringify(metrics));
}
