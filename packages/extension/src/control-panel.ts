import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import {
  controlPanelHtml,
  isDetachRequest,
  panelAction,
  READ_ONLY_ACTIONS,
  type PanelState,
} from "./control-panel-html";

export class ControlPanel implements vscode.Disposable {
  private panel?: vscode.WebviewPanel;
  private busy = false;

  constructor(private readonly snapshot: () => PanelState) {}

  show(): void {
    if (this.panel) {
      this.panel.reveal();
      this.refresh();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "vivativo.controlPanel",
      vscode.l10n.t("Vivativo Control Panel"),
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
        if (
          value &&
          typeof value === "object" &&
          Object.keys(value).length === 1 &&
          "ready" in value &&
          value.ready === true
        ) {
          this.refresh();
          if (!this.busy) void panel.webview.postMessage({ kind: "done" });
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
              vscode.l10n.t(
                "Floating window unavailable. Try Move into New Window from the editor tab menu.",
              ),
            );
          }
          return;
        }
        const action = panelAction(value);
        if (!action || this.busy) return;
        if (
          !vscode.workspace.isTrusted &&
          !READ_ONLY_ACTIONS.includes(action)
        ) {
          void panel.webview.postMessage({ kind: "done" });
          return;
        }
        this.busy = true;
        try {
          await vscode.commands.executeCommand("vivativo." + action);
        } finally {
          this.busy = false;
          this.refresh();
          if (this.panel) void this.panel.webview.postMessage({ kind: "done" });
        }
      },
    );
    panel.onDidDispose(() => {
      clearInterval(timer);
      receiver.dispose();
      if (this.panel === panel) this.panel = undefined;
    });
    panel.webview.html = controlPanelHtml(randomBytes(16).toString("hex"), {
      title: vscode.l10n.t("Vivativo Control Panel"),
      description: vscode.l10n.t(
        "Manage your development workspace and Android emulator from the editor.",
      ),
      detach: vscode.l10n.t("Open floating window"),
      detachHint: vscode.l10n.t(
        "Drag the editor tab outside VS Code or move it into a new window. Use VS Code's tab controls to return it.",
      ),
      workspace: vscode.l10n.t("Workspace"),
      device: vscode.l10n.t("Selected emulator"),
      profile: vscode.l10n.t("Active profile"),
      reload: vscode.l10n.t("Smart Reload"),
      androidReload: vscode.l10n.t("Android Smart Reload"),
      services: vscode.l10n.t("Services and lifecycle"),
      devices: vscode.l10n.t("Emulators"),
      noDevices: vscode.l10n.t(
        "No emulator has been queried. Use Select emulator.",
      ),
      views: vscode.l10n.t("Screen views and logs"),
      noViews: vscode.l10n.t(
        "No screen view or live log is active. The emulator runs independently of them.",
      ),
      resources: vscode.l10n.t("Computer resources"),
      restricted: vscode.l10n.t("Restricted Mode: execution is disabled."),
      empty: vscode.l10n.t("No active services"),
      on: vscode.l10n.t("Enabled"),
      off: vscode.l10n.t("Disabled"),
      unset: vscode.l10n.t("Not selected"),
      groups: [
        vscode.l10n.t("Workspace orchestration"),
        vscode.l10n.t("Reload and diagnostics"),
        vscode.l10n.t("Android lifecycle"),
        vscode.l10n.t("Android Live View"),
        vscode.l10n.t("Databases"),
      ],
      actions: {
        scan: vscode.l10n.t("Scan workspace"),
        generateManifest: vscode.l10n.t("Generate manifest"),
        review: vscode.l10n.t("Review execution plan"),
        start: vscode.l10n.t("Start workspace"),
        stop: vscode.l10n.t("Stop workspace"),
        restart: vscode.l10n.t("Restart service"),
        toggleReload: vscode.l10n.t("Toggle Smart Reload"),
        serviceReload: vscode.l10n.t("Pause or resume a service reload"),
        androidSmartReload: vscode.l10n.t("Toggle Android Smart Reload"),
        web: vscode.l10n.t("Open web preview"),
        doctor: vscode.l10n.t("Run Doctor"),
        exportDiagnostics: vscode.l10n.t("Export diagnostics"),
        serviceLogs: vscode.l10n.t("Open service logs"),
        android: vscode.l10n.t("Select emulator"),
        androidImages: vscode.l10n.t("Review installed images"),
        listAvds: vscode.l10n.t("List installed AVDs"),
        createAvd: vscode.l10n.t("Create AVD"),
        bootAvd: vscode.l10n.t("Boot installed AVD"),
        buildAndroid: vscode.l10n.t("Build Android"),
        deployAndroid: vscode.l10n.t("Deploy APK"),
        androidLiveView: vscode.l10n.t("Open experimental Live View"),
        androidExternalViewer: vscode.l10n.t("Open or close external viewer"),
        androidSnapshot: vscode.l10n.t("Capture read-only snapshot"),
        androidSaveScreenshot: vscode.l10n.t("Save screenshot on emulator"),
        androidNavigate: vscode.l10n.t("Navigate emulator"),
        androidLogcat: vscode.l10n.t("Capture application logs"),
        androidFollowLogcat: vscode.l10n.t("Start or stop live app log"),
        databaseCredentials: vscode.l10n.t("Manage database credentials"),
        inspectDatabase: vscode.l10n.t("Inspect database structure"),
        composePull: vscode.l10n.t("Download Compose image"),
      },
    });
  }

  refresh(): void {
    if (this.panel)
      void this.panel.webview.postMessage({
        kind: "state",
        state: this.snapshot(),
      });
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
