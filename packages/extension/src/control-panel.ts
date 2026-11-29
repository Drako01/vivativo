import * as vscode from "vscode";
import { saveLanguage, selectedLanguage, t } from "./language";
import { randomBytes } from "node:crypto";
import {
  controlPanelHtml,
  isDetachRequest,
  languageRequest,
  panelAction,
  READ_ONLY_ACTIONS,
  soleProperty,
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
          if (!this.busy) void panel.webview.postMessage({ kind: "done" });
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
    this.render(panel);
  }

  /** Rebuilds the open panel, for example after a language change. */
  redraw(): void {
    if (this.panel) this.render(this.panel);
  }

  private render(panel: vscode.WebviewPanel): void {
    panel.title = t("Vivativo Control Panel");
    panel.webview.html = controlPanelHtml(randomBytes(16).toString("hex"), {
      title: t("Vivativo Control Panel"),
      description: t(
        "Manage your development workspace and Android emulator from the editor.",
      ),
      detach: t("Open floating window"),
      language: t("Language"),
      languageAuto: t("Automatic (VS Code language)"),
      selectedLanguage: selectedLanguage(),
      detachHint: t(
        "Drag the editor tab outside VS Code or move it into a new window. Use VS Code's tab controls to return it.",
      ),
      workspace: t("Workspace"),
      device: t("Selected emulator"),
      profile: t("Active profile"),
      reload: t("Smart Reload"),
      androidReload: t("Android Smart Reload"),
      services: t("Services and lifecycle"),
      devices: t("Emulators"),
      noDevices: t("No emulator has been queried. Use Select emulator."),
      views: t("Screen views and logs"),
      noViews: t(
        "No screen view or live log is active. The emulator runs independently of them.",
      ),
      resources: t("Computer resources"),
      restricted: t("Restricted Mode: execution is disabled."),
      empty: t("No active services"),
      on: t("Enabled"),
      off: t("Disabled"),
      unset: t("Not selected"),
      groups: [
        t("Workspace orchestration"),
        t("Reload and diagnostics"),
        t("Android lifecycle"),
        t("Android Live View"),
        t("Databases"),
      ],
      actions: {
        scan: t("Scan workspace"),
        generateManifest: t("Generate manifest"),
        review: t("Review execution plan"),
        start: t("Start workspace"),
        stop: t("Stop workspace"),
        restart: t("Restart service"),
        toggleReload: t("Toggle Smart Reload"),
        serviceReload: t("Pause or resume a service reload"),
        androidSmartReload: t("Toggle Android Smart Reload"),
        web: t("Open web preview"),
        doctor: t("Run Doctor"),
        exportDiagnostics: t("Export diagnostics"),
        serviceLogs: t("Open service logs"),
        android: t("Select emulator"),
        androidImages: t("Review installed images"),
        listAvds: t("List installed AVDs"),
        createAvd: t("Create AVD"),
        bootAvd: t("Boot installed AVD"),
        buildAndroid: t("Build Android"),
        deployAndroid: t("Deploy APK"),
        androidLiveView: t("Open experimental Live View"),
        androidExternalViewer: t("Open or close external viewer"),
        androidSnapshot: t("Capture read-only snapshot"),
        androidSaveScreenshot: t("Save screenshot on emulator"),
        androidNavigate: t("Navigate emulator"),
        androidLogcat: t("Capture application logs"),
        androidFollowLogcat: t("Start or stop live app log"),
        databaseCredentials: t("Manage database credentials"),
        inspectDatabase: t("Inspect database structure"),
        composePull: t("Download Compose image"),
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
