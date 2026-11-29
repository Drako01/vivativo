// Runs inside the VS Code Extension Host.
import * as vscode from "vscode";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseManifest } from "../../packages/contracts/src/manifest";
import { PANEL_ACTIONS } from "../../packages/extension/src/control-panel-html";

async function until<T>(what: string, read: () => T | undefined): Promise<T> {
  for (let attempt = 0; attempt < 150; attempt++) {
    const value = read();
    if (value) return value;
    await delay(100);
  }
  throw new Error("Timed out waiting for " + what);
}

/** Runs a command and returns the untitled document it opens. */
async function document(command: string, language: string) {
  await vscode.commands.executeCommand(command);
  return until(command, () => {
    const open = vscode.window.activeTextEditor?.document;
    return open?.isUntitled && open.languageId === language
      ? open.getText()
      : undefined;
  });
}

/** Whether a Webview can configure the H.264 decoder Live View needs. */
async function videoDecoderSupport(): Promise<string> {
  const panel = vscode.window.createWebviewPanel(
    "vivativo.probe",
    "probe",
    vscode.ViewColumn.One,
    { enableScripts: true, localResourceRoots: [] },
  );
  try {
    const answer = new Promise<string>((resolve, reject) => {
      panel.webview.onDidReceiveMessage(resolve);
      setTimeout(() => reject(new Error("probe-timeout")), 30000).unref();
    });
    panel.webview.html = `<!doctype html><script>
      const api = acquireVsCodeApi();
      (async () => {
        if (typeof VideoDecoder === "undefined") return "no-VideoDecoder";
        const result = await VideoDecoder.isConfigSupported({ codec: "avc1.42E01E" });
        return result.supported ? "h264-supported" : "h264-unsupported";
      })().then(value => api.postMessage(value), () => api.postMessage("probe-failed"));
    </script>`;
    return await answer;
  } finally {
    panel.dispose();
  }
}

export async function run(): Promise<void> {
  const trusted = process.env.VIVATIVO_EXPECT_TRUSTED === "true";
  assert.equal(vscode.workspace.isTrusted, trusted);
  const folder = vscode.workspace.workspaceFolders![0]!.uri.fsPath;
  const extension = vscode.extensions.getExtension("drako01.vivativo");
  assert.ok(extension, "extension not found");
  await extension.activate();

  const contributed: string[] = extension.packageJSON.contributes.commands.map(
    (item: { command: string }) => item.command,
  );
  const registered = new Set(await vscode.commands.getCommands(true));
  for (const command of contributed)
    assert.ok(registered.has(command), "not registered: " + command);
  for (const action of PANEL_ACTIONS)
    assert.ok(contributed.includes("vivativo." + action), action);

  await vscode.commands.executeCommand("vivativo.openControlPanel");
  await until("control panel tab", () =>
    vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .find((tab) => tab.label === "Vivativo Control Panel"),
  );

  const report = JSON.parse(
    await document("vivativo.exportDiagnostics", "json"),
  );
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.host.trusted, trusted);
  assert.deepEqual(report.services, []);
  assert.ok(!JSON.stringify(report).includes(JSON.stringify(folder)));

  const draft = parseManifest(
    await document("vivativo.generateManifest", "yaml"),
  );
  assert.deepEqual(draft.services["service-1"]?.exec, {
    file: "pnpm",
    args: ["run", "dev"],
  });

  if (!trusted) {
    // Returns after reporting the refusal; nothing may have run.
    await vscode.commands.executeCommand("vivativo.start");
    await delay(1000);
    assert.equal(existsSync(join(folder, "executed")), false);
  }

  console.log(
    `Vivativo host checks passed: VS Code ${vscode.version}, trusted=${trusted}, webview decoder=${await videoDecoderSupport()}`,
  );
}
