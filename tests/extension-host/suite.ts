// Runs inside the VS Code Extension Host.
import * as vscode from "vscode";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseManifest } from "../../packages/contracts/src/manifest";
import {} from "../../packages/extension/src/control-panel-html";
import {
  PANEL_ACTIONS,
  READ_ONLY_ACTIONS,
} from "../../packages/extension/src/control-panel-model";
import { webPreviewHtml } from "../../packages/extension/src/web-preview-html";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";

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

/** Whether the real web preview page runs a loopback application's scripts. */
async function webPreviewLoads(): Promise<string> {
  const server = createServer((_, response) => {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<script>parent.postMessage('framed-app','*')</script>");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  const panel = vscode.window.createWebviewPanel(
    "vivativo.probe",
    "preview",
    vscode.ViewColumn.One,
    { enableScripts: true, localResourceRoots: [] },
  );
  try {
    const answer = new Promise<string>((resolve, reject) => {
      panel.webview.onDidReceiveMessage((value) => resolve(value.framed));
      setTimeout(() => reject(new Error("preview-timeout")), 30000).unref();
    });
    // A relay added to the product script reports the framed page's message.
    panel.webview.html = webPreviewHtml("b".repeat(32), url, {
      reload: "r",
      browser: "b",
      hint: "h",
      frame: "f",
    }).replace(
      'const frame = document.getElementById("page");',
      (line) =>
        line +
        `addEventListener("message", event => { if (event.data === "framed-app") vscode.postMessage({framed: event.data}); });`,
    );
    return await answer;
  } finally {
    panel.dispose();
    server.close();
    server.closeAllConnections();
  }
}

export async function run(): Promise<void> {
  const trusted = process.env.VIVATIVO_EXPECT_TRUSTED === "true";
  assert.equal(vscode.workspace.isTrusted, trusted);
  const folder = vscode.workspace.workspaceFolders![0]!.uri.fsPath;
  const extension = vscode.extensions.getExtension("armotusitio.vivativo");
  assert.ok(extension, "extension not found");
  const activationStart = performance.now();
  await extension.activate();
  const activationMs = Math.round(performance.now() - activationStart);
  // Generous for shared runners; the extension may already be active.
  assert.ok(activationMs < 3000, `activation took ${activationMs} ms`);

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

  // The language setting works without any VS Code language pack.
  const settings = vscode.workspace.getConfiguration("vivativo");
  for (const [language, title] of [
    ["es", "Vivativo · Panel de control"],
    ["en", "Vivativo Control Panel"],
    [undefined, "Vivativo Control Panel"],
  ]) {
    await settings.update(
      "language",
      language,
      vscode.ConfigurationTarget.Global,
    );
    await until("panel title " + title, () =>
      vscode.window.tabGroups.all
        .flatMap((group) => group.tabs)
        .find((tab) => tab.label === title),
    );
  }

  // Results open as a page the person can read, also in Restricted Mode.
  await vscode.commands.executeCommand("vivativo.scan");
  await until("analysis tab", () =>
    vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .find((tab) => tab.label === "Project analysis"),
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
    // Every action that needs trust must refuse at once, without opening a
    // picker or a dialog and without running anything.
    for (const action of PANEL_ACTIONS) {
      if (READ_ONLY_ACTIONS.includes(action)) continue;
      const refused = await Promise.race([
        vscode.commands.executeCommand("vivativo." + action).then(() => true),
        delay(10000).then(() => false),
      ]);
      assert.ok(refused, "waited for input in Restricted Mode: " + action);
    }
    await delay(1000);
    assert.equal(existsSync(join(folder, "executed")), false);
  }

  assert.equal(await webPreviewLoads(), "framed-app");

  console.log(
    `Vivativo host checks passed: VS Code ${vscode.version}, trusted=${trusted}, activation=${activationMs}ms, webview decoder=${await videoDecoderSupport()}`,
  );
}
