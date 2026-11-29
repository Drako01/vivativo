import * as vscode from "vscode";
import { saveLanguage, t } from "./language";
import { panelLabels } from "./control-panel-labels";
import {
  panelView,
  READ_ONLY_ACTIONS,
  type PanelAction,
} from "./control-panel-model";
import { randomBytes } from "node:crypto";
import {
  controlPanelHtml,
  isDetachRequest,
  languageRequest,
  panelAction,
  soleProperty,
  type PanelState,
} from "./control-panel-html";

export class ControlPanel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  /** The action in progress. Stop runs next to it, never behind it. */
  private pending?: PanelAction;
  private stopping = false;

  constructor(private readonly snapshot: () => PanelState) {}

  show(): void {
    if (this.panel) {
      this.panel.reveal();
      this.refresh();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "vivativo.controlPanel",
      t("Vivativo Control Panel"),
      vscode.ViewColumn.One,
      { enableScripts: true, localResourceRoots: [] },
    );
    this.panel = panel;
    // Resource figures stay current while the panel can be seen.
    const timer = setInterval(() => {
      if (panel.visible) this.refresh();
    }, 5000);
    const receiver = panel.webview.onDidReceiveMessage(
      async (value: unknown) => {
        if (this.panel !== panel) return;
        if (soleProperty(value, "ready") === true) {
          this.refresh();
          return;
        }
        const language = languageRequest(value);
        if (language) {
          if (panel.active) await saveLanguage(language);
          return;
        }
        if (isDetachRequest(value)) {
          if (!panel.active) return;
          try {
            await vscode.commands.executeCommand(
              "workbench.action.moveEditorToNewWindow",
            );
          } catch {
            void vscode.window.showWarningMessage(
              t(
                "Floating window unavailable. Try Move into New Window from the editor tab menu.",
              ),
            );
          }
          return;
        }
        const action = panelAction(value);
        if (!action) return;
        await this.run(action);
      },
    );
    panel.onDidDispose(() => {
      clearInterval(timer);
      receiver.dispose();
      if (this.panel === panel) this.panel = undefined;
    });
    this.render(panel);
  }

  private async run(action: PanelAction): Promise<void> {
    const stop = action === "stop";
    const taken = stop ? this.stopping : this.pending !== undefined;
    const refused =
      !vscode.workspace.isTrusted && !READ_ONLY_ACTIONS.includes(action);
    if (taken || refused) {
      this.refresh();
      return;
    }
    if (stop) this.stopping = true;
    else this.pending = action;
    this.refresh();
    try {
      await vscode.commands.executeCommand("vivativo." + action);
    } finally {
      if (stop) this.stopping = false;
      else this.pending = undefined;
      this.refresh();
    }
  }

  /** Rebuilds the open panel, for example after a language change. */
  redraw(): void {
    if (this.panel) this.render(this.panel);
  }

  private render(panel: vscode.WebviewPanel): void {
    panel.title = t("Vivativo Control Panel");
    panel.webview.html = controlPanelHtml(
      randomBytes(16).toString("hex"),
      panelLabels(),
    );
  }

  refresh(): void {
    if (!this.panel) return;
    const state = this.snapshot();
    void this.panel.webview.postMessage({
      kind: "state",
      state,
      view: panelView(state.facts, state.services),
      pending: this.pending,
    });
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
