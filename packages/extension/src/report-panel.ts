import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { reportHtml, type Report } from "./report-html";

/** One tab for results: a new result replaces the previous one. */
export class ReportPanel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;

  show(report: Report): void {
    if (!this.panel) {
      const panel = vscode.window.createWebviewPanel(
        "vivativo.report",
        report.eyebrow,
        vscode.ViewColumn.Active,
        { enableScripts: false, localResourceRoots: [] },
      );
      panel.onDidDispose(() => {
        if (this.panel === panel) this.panel = undefined;
      });
      this.panel = panel;
    }
    this.panel.title = report.eyebrow;
    this.panel.webview.html = reportHtml(
      randomBytes(16).toString("hex"),
      report,
      vscode.env.language,
    );
    this.panel.reveal();
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
