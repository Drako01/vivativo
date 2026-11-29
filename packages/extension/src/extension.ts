import * as vscode from "vscode";
import { applyLanguage, t } from "./language";
import { randomBytes } from "node:crypto";
import { realpath } from "node:fs/promises";
import { existsSync } from "node:fs";
import { serviceStatus, type PanelFacts } from "./control-panel-model";
import { basename, dirname, join, relative } from "node:path";
import { scan } from "../../scanner/src/scan";
import { assembleTask } from "../../scanner/src/android-project";
import { serviceKey, workspaceIdentities } from "../../scanner/src/workspaces";
import { proposeManifest } from "../../scanner/src/proposal";
import { parseManifest, type Manifest } from "../../contracts/src/manifest";
import { review } from "../../core/src/approval";
import { Session, type MigrationRequest } from "../../core/src/session";
import { formatEntry } from "../../core/src/service-logs";
import { ReloadControl } from "../../core/src/reload-control";
import { RotatingLog } from "../../runtime/src/rotating-log";
import {
  changeKind,
  normalizeReloadPath,
  ReloadCoordinator,
  serviceImpact,
} from "../../core/src/reload";
import {
  androidImpact,
  keepsPreviousApplication,
  prepareAndroidReload,
  reloadVariant,
  runAndroidReload,
} from "../../adapter-android/src/incremental-reload";
import { parseReloadModules } from "../../adapter-android/src/reload-modules";
import { suggestReloadModules } from "../../adapter-android/src/module-discovery";
import { redact } from "../../runtime/src/redact";
import { ReportPanel } from "./report-panel";
import { errorHelp, TRUST_COMMAND } from "./error-help";
import { panelLabels } from "./control-panel-labels";
import {
  avdsReport,
  detailsReport,
  doctorReport,
  imagesReport,
  planReport,
  scanReport,
} from "./reports";
import { describeError } from "../../contracts/src/errors";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import { discoverJdk, discoverSdk } from "../../adapter-android/src/discovery";
import {
  avdNamePattern,
  listInstalledAvds,
} from "../../adapter-android/src/avds";
import {
  assertAvdNameFree,
  avdHome,
  avdManagerRunner,
  createAvd,
  discoverAvdManager,
  installedAvds,
  listDeviceProfiles,
} from "../../adapter-android/src/avd-create";
import { installedSystemImages } from "../../adapter-android/src/installed-images";
import { selectImages } from "../../adapter-android/src/images";
import {
  bootExistingAvd,
  bootManagedAvd,
  type ManagedEmulator,
} from "../../adapter-android/src/boot";
import {
  inventory,
  verifyDevice,
  type DeviceIdentity,
} from "../../adapter-android/src/adb";
import { deployApk } from "../../adapter-android/src/deploy";
import {
  navigateAndroid,
  type Navigation,
} from "../../adapter-android/src/navigation";
import {
  readAppLogcat,
  validApplicationId,
} from "../../adapter-android/src/logcat";
import { catalogApks } from "../../adapter-android/src/catalog";
import { androidDoctor } from "../../adapter-android/src/doctor";
import { followAppLogcat } from "../../adapter-android/src/logcat-stream";
import { resolveApk } from "../../adapter-android/src/metadata";
import {
  assertPinnedServer,
  SCRCPY_PIN,
} from "../../device-bridge/src/scrcpy-pin";
import { showLivePreview } from "./live-preview";
import {
  resolveViewer,
  startExternalViewer,
} from "../../device-bridge/src/external-viewer";
import type { OwnedProcess } from "../../runtime/src/process";
import {
  canOfferPreviewRetry,
  canOfferSnapshot,
} from "../../device-bridge/src/recovery";
import {
  adbScreenshotDevice,
  captureScreenshot,
  saveScreenshotOnDevice,
} from "../../adapter-android/src/screenshot";
import { snapshotHtml } from "./snapshot-html";
import { webPreviewHtml, webPreviewMessage } from "./web-preview-html";
import { inspectFrameTarget } from "../../runtime/src/frame-policy";
import { LIVE_VIEW_DURATIONS } from "../../device-bridge/src/server-session";
import { ControlPanel } from "./control-panel";
import {
  prepareGradleBuild,
  runGradleBuild,
  validAssembleTask,
} from "../../adapter-android/src/gradle";

import { verifyWindowsHelper } from "../../runtime/src/windows-helper";
import { composeImages } from "../../runtime/src/compose";
import { confined, directory } from "../../runtime/src/paths";
import { CredentialVault } from "../../runtime/src/credential-vault";
import {
  credentialRecipients,
  databaseCheck,
} from "../../runtime/src/database-readiness";
import { manageDatabaseCredentials } from "./credential-commands";
import { buildDiagnostics } from "../../core/src/diagnostics";
import { inspectDatabase } from "../../runtime/src/database-inspect";
import { sqliteSchema } from "../../runtime/src/sqlite-schema";
import { credentialBinding } from "../../contracts/src/credential";
import { supportsAuthenticatedReadiness } from "../../contracts/src/database";
import {
  resourceMonitor,
  type ResourceSample,
} from "../../runtime/src/resources";

declare const __VIVATIVO_WINDOWS_HELPER_SHA256__: string;

let cleanup: () => Promise<void> = async () => {};
class Launcher implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  redraw(): void {
    this.changed.fire();
  }
  getTreeItem(item: vscode.TreeItem): vscode.TreeItem {
    return item;
  }
  getChildren(): vscode.TreeItem[] {
    const label = t("Open Vivativo");
    const item = new vscode.TreeItem(label);
    item.command = { command: "vivativo.openControlPanel", title: label };
    item.iconPath = new vscode.ThemeIcon("dashboard");
    return [item];
  }
}
async function selectRoot() {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) throw new Error("workspace-missing");
  const folder =
    folders.length === 1
      ? folders[0]
      : await vscode.window.showWorkspaceFolderPick();
  if (!folder || folder.uri.scheme !== "file" || vscode.env.remoteName)
    throw new Error("workspace-not-local");
  return folder;
}
/** In order of preference. */
const MANIFEST_NAMES = ["vivativo.yaml", "vivativo.json"] as const;
async function load(root: string) {
  for (const name of MANIFEST_NAMES) {
    try {
      const contents = await readBoundedFile(root, name, 256 * 1024);
      const source = contents.toString("utf8");
      return { source, manifest: parseManifest(source) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  throw new Error("config-missing");
}
function trusted() {
  if (!vscode.workspace.isTrusted) throw new Error("workspace-trust-required");
}
export function activate(ctx: vscode.ExtensionContext) {
  applyLanguage(ctx.extensionPath);
  const windowsHelper = __VIVATIVO_WINDOWS_HELPER_SHA256__
    ? {
        extensionRoot: ctx.extensionPath,
        sha256: __VIVATIVO_WINDOWS_HELPER_SHA256__,
      }
    : undefined;
  const checkGradleHost = async () => {
    if (process.platform !== "win32") return;
    if (!windowsHelper) throw new Error("windows-job-helper-unavailable");
    await verifyWindowsHelper(windowsHelper);
  };
  const output = vscode.window.createOutputChannel("Vivativo");
  const launcherItems = new Launcher();
  const launcher = vscode.window.createTreeView("vivativo.services", {
    treeDataProvider: launcherItems,
  });
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
  );
  const showIdle = () => {
    status.text = "Vivativo: " + t("idle");
  };
  showIdle();
  status.command = "vivativo.openControlPanel";
  status.show();
  const reports = new ReportPanel();
  ctx.subscriptions.push(output, launcher, status, reports);
  let session: Session | undefined,
    root: string | undefined,
    manifest: Manifest | undefined,
    profile: string | undefined,
    digest: string | undefined;
  let selectedDevice: DeviceIdentity | undefined,
    deviceRoot: string | undefined,
    selectedAdb: string | undefined;
  let bootBusy = false;
  let bootAbort: AbortController | undefined;
  let bootRunning: Promise<void> | undefined;
  let managedEmulator: ManagedEmulator | undefined;
  let logFile: RotatingLog | undefined;
  let reloadControl = new ReloadControl();
  const reloadSummary = (id: string) => {
    if (!auto || !session?.manifestHasWatch(id)) return "";
    const metrics = reloadControl.metrics(id);
    return [
      metrics.paused
        ? t("reload paused ({0} changes held)", metrics.held)
        : t("watching"),
      metrics.lastMs === undefined
        ? ""
        : t("last {0} ms, average {1} ms", metrics.lastMs, metrics.averageMs!),
      metrics.failures ? t("{0} failed", metrics.failures) : "",
    ]
      .filter(Boolean)
      .join(" · ");
  };
  let logcatAbort: AbortController | undefined;
  let logcatChannel: vscode.OutputChannel | undefined;
  ctx.subscriptions.push({
    dispose: () => {
      logcatAbort?.abort();
      logcatChannel?.dispose();
    },
  });
  let externalViewer: OwnedProcess | undefined;
  let externalViewerAbort: AbortController | undefined;
  let liveBusy = false;
  let liveAbort: AbortController | undefined;
  let liveRunning: Promise<void> | undefined;
  let snapshotPanel: vscode.WebviewPanel | undefined;
  let snapshotAbort: AbortController | undefined;
  let gradleBusy = false;
  let gradleAbort: AbortController | undefined;
  let gradleRunning: Promise<void> | undefined;
  let watcher: vscode.FileSystemWatcher | undefined;
  let reloadQueue: ReloadCoordinator | undefined;
  let androidQueue: ReloadCoordinator | undefined;
  let androidWatcher: vscode.FileSystemWatcher | undefined;
  let androidAbort: AbortController | undefined;
  let androidBusy = false;
  let deployBusy = false;
  let androidState = "";
  let androidStopping: Promise<void> | undefined;
  let auto = false,
    busy = false;
  // Kept after Stop so its logs can still be exported.
  let lastSession: { run: Session; manifest: Manifest } | undefined;
  const monitor = resourceMonitor();
  let sample: { at: number; value: ResourceSample } | undefined;
  const resources = () => {
    // Very short intervals would make the CPU share meaningless.
    if (!sample || Date.now() - sample.at > 2000)
      sample = { at: Date.now(), value: monitor() };
    return sample.value;
  };
  const resourceText = (value: ResourceSample) =>
    [
      t("Free memory: {0} of {1} MB", value.freeMb, value.totalMb),
      value.cpuPercent === undefined ? "" : t("CPU: {0}%", value.cpuPercent),
      value.pressure === "high"
        ? t(
            "High load: choose the light profile for the emulator and the live screen.",
          )
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
  const phaseNames = (phase: string) =>
    ({
      idle: t("idle"),
      starting: t("starting"),
      "waiting-ready": t("waiting for readiness"),
      ready: t("ready"),
      degraded: t("degraded"),
      reloading: t("reloading"),
      stopping: t("stopping"),
      stopped: t("stopped"),
      failed: t("failed"),
    })[phase] ?? phase;
  const problemText = (error: string | undefined) => {
    if (!error) return "";
    const problem = describeError(new Error(error));
    return problem.code === "unexpected-error"
      ? error
      : `${t(problem.message)} (${problem.code})`;
  };
  let knownDevices: { serial: string; state: string; avd?: string }[] = [];
  const deviceTexts = () =>
    knownDevices.map((device) =>
      [
        `${device.avd ?? t("unnamed")} (${device.serial})`,
        device.state,
        selectedDevice?.serial === device.serial ? t("selected") : "",
        managedEmulator?.identity.serial === device.serial
          ? t("Managed emulator")
          : t("External emulator"),
      ]
        .filter(Boolean)
        .join(" · "),
    );
  const activeViews = () =>
    [
      liveAbort ? t("The live screen is open") : "",
      externalViewer ? t("External viewer window is open") : "",
      logcatAbort ? t("Live application log is following") : "",
    ].filter(Boolean);
  const panelFacts = (): PanelFacts => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const running = session !== undefined;
    return {
      trusted: vscode.workspace.isTrusted,
      folder: folders.length > 0,
      configured: folders.some((folder) =>
        MANIFEST_NAMES.some((name) =>
          existsSync(join(folder.uri.fsPath, name)),
        ),
      ),
      running,
      ran: lastSession !== undefined,
      web:
        running &&
        Object.values(manifest?.services ?? {}).some((spec) => spec.url),
      emulator: selectedDevice !== undefined,
      managedEmulator: managedEmulator !== undefined,
      active: [
        session,
        managedEmulator,
        watcher,
        androidWatcher,
        bootAbort,
        gradleAbort,
        liveAbort,
        logcatAbort,
        externalViewer,
        snapshotPanel,
      ].some(Boolean),
      reload: auto,
      androidReloading: androidQueue !== undefined,
      logFollowing: logcatAbort !== undefined,
      viewerOpen: externalViewerAbort !== undefined,
    };
  };
  const panel = new ControlPanel(() => ({
    facts: panelFacts(),
    workspace: basename(root ?? "") || (vscode.workspace.name ?? ""),
    device: selectedDevice
      ? selectedDevice.avd +
        " (" +
        selectedDevice.serial +
        ") · " +
        (managedEmulator?.identity === selectedDevice
          ? t("Managed emulator")
          : t("External emulator"))
      : "",
    profile: session ? (profile ?? "") : "",
    androidReload: androidState,
    services: [...(session?.states.entries() ?? [])].map(([name, state]) => {
      const needs =
        lastSession?.manifest.services[name]?.dependsOn.map(
          (dependency) => dependency.service,
        ) ?? [];
      return {
        name: serviceName(name),
        status: serviceStatus(state.phase),
        phase: phaseNames(state.phase),
        ownership:
          state.ownership === "managed"
            ? t("started by Vivativo")
            : state.ownership === "external"
              ? t("external")
              : "",
        reload: reloadSummary(name),
        dependsOn: needs.length ? t("depends on {0}", needs.join(", ")) : "",
        problem: problemText(state.error),
      };
    }),
    devices: deviceTexts(),
    views: activeViews(),
    resources: {
      text: resourceText(resources()),
      high: resources().pressure === "high",
    },
  }));
  // A quiet hint while services run; it never interrupts.
  const pressureTimer = setInterval(() => {
    if (!session) return;
    status.tooltip =
      resources().pressure === "high" ? resourceText(resources()) : undefined;
    status.backgroundColor =
      resources().pressure === "high"
        ? new vscode.ThemeColor("statusBarItem.warningBackground")
        : undefined;
  }, 15000);
  ctx.subscriptions.push({ dispose: () => clearInterval(pressureTimer) });
  /** Standard or light, with the light one first under load. */
  const chooseLight = async (
    placeHolder: string,
  ): Promise<boolean | undefined> => {
    const standard = { label: t("Standard"), light: false };
    const light = { label: t("Light"), light: true };
    const picked = await vscode.window.showQuickPick(
      resources().pressure === "high" ? [light, standard] : [standard, light],
      { placeHolder },
    );
    return picked?.light;
  };
  ctx.subscriptions.push(
    panel,
    vscode.commands.registerCommand("vivativo.openControlPanel", () =>
      panel.show(),
    ),
    launcher.onDidChangeVisibility(({ visible }) => {
      if (visible) panel.show();
    }),
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (!change.affectsConfiguration("vivativo.language")) return;
      applyLanguage(ctx.extensionPath);
      launcherItems.redraw();
      if (session) refresh();
      else showIdle();
      panel.redraw();
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => panel.refresh()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => panel.refresh()),
  );
  const clearWatch = () => {
    watcher?.dispose();
    watcher = undefined;
    reloadQueue?.dispose();
    auto = false;
    panel.refresh();
  };
  const stopAndroidReload = async () => {
    if (androidStopping) return androidStopping;
    androidWatcher?.dispose();
    androidWatcher = undefined;
    androidAbort?.abort();
    const queue = androidQueue;
    queue?.dispose();
    androidStopping = (async () => {
      await queue?.drain();
      androidQueue = undefined;
      androidAbort = undefined;
      androidStopping = undefined;
      androidState = t("Paused");
      panel.refresh();
    })();
    return androidStopping;
  };
  const refresh = () => {
    panel.refresh();
    const states = [...(session?.states.values() ?? [])];
    if (!states.length) {
      showIdle();
      return;
    }
    status.text =
      "Vivativo: " +
      t(
        "{0}/{1} ready",
        states.filter((s) => s.phase === "ready").length,
        states.length,
      );
  };
  const confirmMigration = async (request: MigrationRequest) => {
    const run = t("Run migration");
    return (
      (await vscode.window.showWarningMessage(
        t("Run migration {0}?", request.service),
        {
          modal: true,
          detail: [
            t("Command: {0}", JSON.stringify(request.command)),
            t("Folder: {0}", request.cwd),
            t(
              "Declared databases: {0}",
              request.databases.join(", ") || t("none"),
            ),
            t(
              "Migrations change data and Vivativo cannot undo them. Make sure you have a backup.",
            ),
          ].join("\n"),
        },
        run,
      )) === run
    );
  };
  const ensureApproved = async () => {
    trusted();
    if (!root || !profile || !digest) throw new Error("plan-missing");
    const next = await load(root);
    if (
      (await review(root, next.manifest, profile, next.source)).digest !==
      digest
    )
      throw new Error("plan-changed");
  };
  const stop = async () => {
    externalViewerAbort?.abort();
    await externalViewer?.stop();
    logcatAbort?.abort();
    snapshotAbort?.abort();
    snapshotPanel?.dispose();
    bootAbort?.abort();
    await bootRunning?.catch(() => undefined);
    clearWatch();
    await stopAndroidReload();
    if (managedEmulator) {
      liveAbort?.abort();
      await liveRunning?.catch(() => undefined);
      gradleAbort?.abort();
      await gradleRunning?.catch(() => undefined);
      await managedEmulator.process.stop();
    }
    await session?.stop();
    await reloadQueue?.drain();
    reloadQueue = undefined;
    session = undefined;
    refresh();
  };
  cleanup = async () => {
    liveAbort?.abort();
    await liveRunning?.catch(() => undefined);
    gradleAbort?.abort();
    await gradleRunning?.catch(() => undefined);
    await stop();
  };
  const command = (name: string, handler: () => Promise<void>) =>
    ctx.subscriptions.push(
      vscode.commands.registerCommand("vivativo." + name, async () => {
        try {
          await handler();
        } catch (e) {
          const problem = describeError(e);
          const detail = redact(e instanceof Error ? e.message : String(e));
          output.appendLine(`[${problem.category}] ${problem.code}: ${detail}`);
          const show = t("Show output");
          const help = errorHelp(problem.code);
          const fix = !help
            ? undefined
            : help === TRUST_COMMAND
              ? t("Manage workspace trust")
              : panelLabels().actions[help].name;
          void vscode.window
            .showErrorMessage(
              `Vivativo: ${t(problem.message)} ${t(problem.action)} (${problem.code})`,
              ...(fix ? [fix, show] : [show]),
            )
            .then((picked) => {
              if (picked === show) output.show();
              else if (fix && picked === fix)
                return vscode.commands.executeCommand(
                  help === TRUST_COMMAND ? help : "vivativo." + help,
                );
            });
        } finally {
          panel.refresh();
        }
      }),
    );
  command("scan", async () => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (!folders.length) throw new Error("workspace-missing");
    if (vscode.env.remoteName || folders.some((f) => f.uri.scheme !== "file"))
      throw new Error("workspace-not-local");
    // Every folder is scanned and keeps its own identity in the result.
    const workspaces = [];
    for (const identity of workspaceIdentities(
      folders.map((folder) => folder.uri.fsPath),
    )) {
      const detections = await scan(identity.path);
      output.appendLine(
        JSON.stringify({ workspace: identity.label, detections }),
      );
      workspaces.push({ label: identity.label, detections });
    }
    reports.show(scanReport(t, workspaces));
  });
  command("generateManifest", async () => {
    const folder = await selectRoot();
    const source = proposeManifest(folder.name, await scan(folder.uri.fsPath));
    const document = await vscode.workspace.openTextDocument({
      language: "yaml",
      content: source,
    });
    await vscode.window.showTextDocument(document, { preview: false });
    void vscode.window.showInformationMessage(
      t(
        "Review the draft, add readiness probes and save as vivativo.yaml. Nothing has been executed.",
      ),
    );
  });
  /**
   * Offers the assemble tasks found by reading the project's Android modules,
   * and always allows typing another one.
   */
  const chooseAssembleTask = async (
    project: string,
    prompt: string,
    validate: (task: string) => string | undefined,
  ): Promise<string | undefined> => {
    const candidates = (await scan(project)).flatMap((detection) =>
      (detection.androidVariants ?? []).map((variant) => ({
        label: assembleTask(detection.androidModule!, variant),
        description: detection.path,
      })),
    );
    const other = t("Type another task");
    const offered = candidates.filter((item) => !validate(item.label));
    if (offered.length) {
      const picked = await vscode.window.showQuickPick(
        [...offered, { label: other, description: "" }],
        { placeHolder: prompt },
      );
      if (!picked) return;
      if (picked.label !== other) return picked.label;
    }
    return vscode.window.showInputBox({
      prompt,
      value: ":app:assembleDebug",
      validateInput: validate,
    });
  };
  /** In a multi-root window, services are named with their folder. */
  const serviceName = (name: string) => {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (folders.length < 2 || !root) return name;
    const identity = workspaceIdentities(
      folders.map((folder) => folder.uri.fsPath),
    ).find((item) => item.path === root);
    return identity ? serviceKey(identity, name) : name;
  };
  const prepare = async () => {
    const folder = await selectRoot();
    const data = await load(folder.uri.fsPath);
    const selected = await vscode.window.showQuickPick(
      Object.keys(data.manifest.profiles),
      { placeHolder: t("Select profile") },
    );
    if (!selected) return;
    const plan = await review(
      folder.uri.fsPath,
      data.manifest,
      selected,
      data.source,
    );
    reports.show(
      planReport(t, {
        root: folder.uri.fsPath,
        profile: selected,
        order: plan.order,
        services: data.manifest.services,
        windowsExecutables: plan.windowsExecutables,
      }),
    );
    // The log keeps what was shown for approval.
    output.appendLine(
      redact(
        JSON.stringify({
          root: folder.uri.fsPath,
          profile: selected,
          order: plan.order,
          windowsExecutables: Object.fromEntries(plan.windowsExecutables),
          services: data.manifest.services,
        }),
      ),
    );
    return { folder, data, selected, plan };
  };
  command("review", async () => {
    await prepare();
  });
  command("start", async () => {
    trusted();
    if (session || busy) throw new Error("session-already-active");
    busy = true;
    try {
      const p = await prepare();
      if (!p) return;
      if (p.plan.windowsExecutables.size) await checkGradleHost();
      const vault = new CredentialVault(
        ctx.secrets,
        ctx.workspaceState,
        await realpath(p.folder.uri.fsPath),
      );
      const recipients = credentialRecipients(
        p.data.manifest,
        p.plan.order,
        vault.list(),
      );
      const start = t("Approve and start");
      const choice = await vscode.window.showWarningMessage(
        t(
          "Run the commands shown in the execution plan in {0}?",
          p.folder.name,
        ) +
          (recipients.length
            ? "\n\n" +
              t(
                "Stored database credentials will be sent to: {0}",
                recipients.join(", "),
              )
            : ""),
        { modal: true },
        start,
      );
      if (choice !== start) return;
      trusted();
      const check = await load(p.folder.uri.fsPath);
      if (
        (
          await review(
            p.folder.uri.fsPath,
            check.manifest,
            p.selected,
            check.source,
          )
        ).digest !== p.plan.digest
      )
        throw new Error("plan-changed");
      root = p.folder.uri.fsPath;
      manifest = p.data.manifest;
      profile = p.selected;
      digest = p.plan.digest;
      session = new Session(
        root,
        manifest,
        profile,
        refresh,
        (_id, _line, entry) => {
          const text = formatEntry(entry);
          output.appendLine(text);
          logFile?.append(text);
        },
        {
          assertApproved: ensureApproved,
          windowsRuntime: windowsHelper
            ? { helper: windowsHelper, executables: p.plan.windowsExecutables }
            : undefined,
          checkDatabase: databaseCheck(vault),
          confirmMigration,
        },
      );
      lastSession = { run: session, manifest };
      // Only the user setting enables it; a workspace cannot.
      logFile = vscode.workspace
        .getConfiguration("vivativo")
        .get<boolean>("logs.writeToFile")
        ? new RotatingLog(ctx.logUri.fsPath, () =>
            output.appendLine(t("The log file could not be written")),
          )
        : undefined;
      if (logFile)
        output.appendLine(
          t("Service logs are also written to {0}", ctx.logUri.fsPath),
        );
      await session.start();
      refresh();
    } finally {
      busy = false;
    }
  });
  command("stop", async () => {
    await stop();
  });
  command("restart", async () => {
    if (auto) throw new Error("manual-restart-needs-reload-paused");
    await reloadQueue?.drain();
    await ensureApproved();
    if (!session) return;
    const id = await vscode.window.showQuickPick([...session.states.keys()], {
      placeHolder: t("Choose the service to restart"),
    });
    if (id && session) {
      await ensureApproved();
      await session.restart(id);
    }
  });
  command("serviceLogs", async () => {
    const run = lastSession?.run;
    if (!run) throw new Error("plan-missing");
    const all = t("All services");
    const picked = await vscode.window.showQuickPick(
      [all, ...run.states.keys()],
      { placeHolder: t("Choose which service logs to open") },
    );
    if (!picked) return;
    const entries = run.logs.entries(picked === all ? undefined : picked);
    await vscode.window.showTextDocument(
      await vscode.workspace.openTextDocument({
        language: "log",
        content: entries.map(formatEntry).join("\n"),
      }),
      { preview: false },
    );
  });
  command("composePull", async () => {
    trusted();
    const folder = await selectRoot();
    const base = await realpath(folder.uri.fsPath);
    const { manifest: current } = await load(base);
    const services = Object.entries(current.services).filter(
      ([, spec]) => spec.compose,
    );
    const picked = await vscode.window.showQuickPick(
      services.map(([id]) => id),
      { placeHolder: t("Choose the Compose service") },
    );
    if (!picked) return;
    const spec = current.services[picked]!;
    const cwd = await directory(base, spec.cwd);
    const controller = new AbortController();
    const target = {
      cwd,
      file: await confined(cwd, spec.compose!.file),
      service: spec.compose!.service,
    };
    trusted();
    const plan = await composeImages(target, controller.signal);
    const download = t("Download image");
    if (
      (await vscode.window.showWarningMessage(
        t(
          "Download {0} from its registry? The image comes from a third party and uses disk space and network.",
          plan.images.join(", "),
        ),
        { modal: true },
        download,
      )) !== download
    )
      return;
    trusted();
    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: t("Downloading Compose image"),
        cancellable: true,
      },
      async (_, token) => {
        const subscription = token.onCancellationRequested(() =>
          controller.abort(),
        );
        try {
          await plan.pull();
        } finally {
          subscription.dispose();
        }
      },
    );
    void vscode.window.showInformationMessage(
      t("Image downloaded. Start the project again."),
    );
  });
  command("inspectDatabase", async () => {
    trusted();
    const folder = await selectRoot();
    const base = await realpath(folder.uri.fsPath);
    const sqlite = t("Open a SQLite file…");
    // A missing configuration still allows inspecting a SQLite file.
    const services = await load(base).then(
      ({ manifest: current }) =>
        Object.entries(current.services).flatMap(([id, spec]) => {
          const binding = credentialBinding(spec);
          return binding && supportsAuthenticatedReadiness(binding.engine)
            ? [{ id, binding }]
            : [];
        }),
      (error: unknown) => {
        if (error instanceof Error && error.message === "config-missing")
          return [];
        throw error;
      },
    );
    const picked = await vscode.window.showQuickPick(
      [...services.map((item) => item.id), sqlite],
      { placeHolder: t("Choose a database to inspect") },
    );
    if (!picked) return;
    let title: string;
    let names: string[];
    let truncated: boolean;
    if (picked === sqlite) {
      const selected = await vscode.window.showOpenDialog({
        defaultUri: folder.uri,
        canSelectMany: false,
        openLabel: t("Inspect SQLite file"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const schema = await sqliteSchema(selected[0].fsPath);
      title = basename(selected[0].fsPath);
      names = schema.objects.map((item) => `${item.type}: ${item.name}`);
      truncated = schema.truncated;
    } else {
      const { binding } = services.find((item) => item.id === picked)!;
      const vault = new CredentialVault(ctx.secrets, ctx.workspaceState, base);
      const read = t("Read structure");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Connect to {0} at {1} with the stored credential and list table or collection names? No records are read.",
            picked,
            `${binding.host}:${binding.port}`,
          ),
          { modal: true },
          read,
        )) !== read
      )
        return;
      trusted();
      const credential = await vault.load(picked, binding);
      if (!credential) throw new Error("credential-invalid");
      const engine = binding.engine;
      if (!supportsAuthenticatedReadiness(engine))
        throw new Error("database-authenticated-health-not-supported");
      const result = await inspectDatabase(
        engine,
        binding,
        credential,
        AbortSignal.timeout(30000),
      );
      title = `${picked} (${engine})`;
      ({ names, truncated } = result);
    }
    await vscode.window.showTextDocument(
      await vscode.workspace.openTextDocument({
        content: [
          t("Structure of {0}", title),
          "",
          ...(names.length ? names : [t("No objects found")]),
          ...(truncated ? ["", t("The list was shortened.")] : []),
        ].join("\n"),
      }),
      { preview: false },
    );
  });
  command("databaseCredentials", async () => {
    trusted();
    const folder = await selectRoot();
    const base = await realpath(folder.uri.fsPath);
    await manageDatabaseCredentials({
      vault: new CredentialVault(ctx.secrets, ctx.workspaceState, base),
      manifest: async () => (await load(base)).manifest,
      trusted,
    });
  });
  command("exportDiagnostics", async () => {
    const folder = await selectRoot();
    const base = await realpath(folder.uri.fsPath);
    const vault = new CredentialVault(ctx.secrets, ctx.workspaceState, base);
    const sameWorkspace = root === folder.uri.fsPath ? lastSession : undefined;
    const report = buildDiagnostics(
      {
        extensionVersion: String(ctx.extension.packageJSON.version),
        editorVersion: vscode.version,
        platform: process.platform,
        arch: process.arch,
        remote: !!vscode.env.remoteName,
        trusted: vscode.workspace.isTrusted,
        android: {
          sdkFound: !!(await discoverSdk(base)),
          jdkFound: !!(await discoverJdk(base)),
        },
        profile: sameWorkspace?.run.profileId,
        services: [...(sameWorkspace?.run.states ?? [])].map(
          ([name, state]) => ({
            name,
            adapter: sameWorkspace!.manifest.services[name]!.adapter,
            phase: state.phase,
            ownership: state.ownership,
            error: state.error,
            logs: sameWorkspace!.run.logs
              .entries(name)
              .map((entry) => entry.line),
          }),
        ),
        storedCredentials: vault.list(),
      },
      await vault.passwords(),
      new Date(),
    );
    // An unsaved document: the user reviews it and decides where it goes.
    await vscode.window.showTextDocument(
      await vscode.workspace.openTextDocument({
        language: "json",
        content: report,
      }),
      { preview: false },
    );
    void vscode.window.showInformationMessage(
      t("Review the report before sharing it; redaction is best effort."),
    );
  });
  command("doctor", async () => {
    const folder = await selectRoot();
    const checks = await androidDoctor(
      folder.uri.fsPath,
      { runTools: vscode.workspace.isTrusted },
      AbortSignal.timeout(60000),
    );
    const host = `${process.platform} ${process.arch}, VS Code ${vscode.version}`;
    output.appendLine(JSON.stringify({ doctor: host, checks }));
    reports.show(doctorReport(t, checks, host));
  });
  command("androidImages", async () => {
    trusted();
    const folder = await selectRoot();
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk) throw new Error("android-sdk-missing");
    const min = await vscode.window.showInputBox({
      prompt: t("Minimum Android API level required by project"),
      value: "21",
      validateInput: (value) =>
        /^[1-9]\d{0,2}$/.test(value)
          ? undefined
          : t("Enter an API level from 1 to 999"),
    });
    if (!min) return;
    const abi = await vscode.window.showQuickPick(
      ["x86_64", "arm64-v8a", "x86"],
      { placeHolder: t("Choose emulator image ABI") },
    );
    if (!abi) return;
    const all = t("Any supported image flavor");
    const play = t("Google Play images only");
    const flavor = await vscode.window.showQuickPick([all, play], {
      placeHolder: t("Choose which kind of image to accept"),
    });
    if (!flavor) return;
    trusted();
    const images = await installedSystemImages(
      sdk.sdk,
      AbortSignal.timeout(15000),
    );
    const compatible = selectImages(images, Number(min), abi, flavor === play);
    reports.show(imagesReport(t, sdk.sdk, images, compatible));
    if (compatible.length === 0) {
      void vscode.window.showWarningMessage(
        t("No installed image matches the selected requirements"),
      );
      return;
    }
    const picked = await vscode.window.showQuickPick(
      compatible.map((image) => ({
        label: image.packageId,
        description: t("Android API {0}", image.api),
      })),
      { placeHolder: t("Review an installed system image") },
    );
    if (picked)
      output.appendLine(
        t("Reviewed image: {0}. No AVD was created.", picked.label),
      );
  });
  command("listAvds", async () => {
    trusted();
    const folder = await selectRoot();
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk?.emulator) throw new Error("android-emulator-tool-missing");
    const choice = await vscode.window.showWarningMessage(
      t("List AVDs using {0}?", sdk.emulator),
      { modal: true },
      t("List AVDs"),
    );
    if (choice !== t("List AVDs")) return;
    trusted();
    const avds = await listInstalledAvds(
      sdk.emulator,
      AbortSignal.timeout(15000),
    );
    reports.show(avdsReport(t, avds));
  });
  command("createAvd", async () => {
    trusted();
    if (bootBusy) throw new Error("avd-operation-in-progress");
    bootBusy = true;
    const controller = new AbortController();
    bootAbort = controller;
    const bounded = (ms: number) =>
      AbortSignal.any([controller.signal, AbortSignal.timeout(ms)]);
    try {
      const folder = await selectRoot();
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk?.emulator) throw new Error("android-emulator-tool-missing");
      const jdk = await discoverJdk(folder.uri.fsPath);
      if (!jdk) throw new Error("jdk-missing");
      const manager = await discoverAvdManager(sdk.sdk);
      if (!manager) throw new Error("android-cmdline-tools-missing");
      const images = await installedSystemImages(sdk.sdk, bounded(15000));
      if (!images.length) throw new Error("android-system-image-missing");
      const picked = await vscode.window.showQuickPick(
        images.map((image) => ({ label: image.packageId, image })),
        { placeHolder: t("Choose an installed system image") },
      );
      if (!picked) return;
      const query = t("Query device profiles");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Run the Android AVD manager from {0} with {1}?",
            manager.toolsDir,
            jdk.java,
          ),
          { modal: true },
          query,
        )) !== query
      )
        return;
      trusted();
      const run = avdManagerRunner(jdk.java, manager);
      const installed = installedAvds(sdk.emulator);
      const device = await vscode.window.showQuickPick(
        await listDeviceProfiles(run, bounded(60000)),
        { placeHolder: t("Choose a device profile") },
      );
      if (!device) return;
      const existing = await installed(bounded(15000));
      const name = await vscode.window.showInputBox({
        prompt: t("Name for the new AVD"),
        validateInput: async (value) => {
          if (!avdNamePattern.test(value))
            return t("Use letters, numbers, dots, dashes and underscores");
          try {
            await assertAvdNameFree(value, existing, avdHome());
          } catch {
            return t("An AVD with this name already exists");
          }
          return undefined;
        },
      });
      if (!name) return;
      const create = t("Create AVD");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Create {0} with {1} and profile {2} in {3}? Nothing is overwritten or downloaded.",
            name,
            picked.image.packageId,
            device,
            avdHome(),
          ),
          { modal: true },
          create,
        )) !== create
      )
        return;
      trusted();
      bootRunning = createAvd(
        { name, device, image: picked.image, run, installed },
        bounded(90000),
      );
      await bootRunning;
      void vscode.window.showInformationMessage(
        t("Emulator {0} created. Use Start emulator to turn it on.", name),
      );
    } finally {
      bootBusy = false;
      bootAbort = undefined;
      bootRunning = undefined;
    }
  });
  command("bootAvd", async () => {
    trusted();
    if (androidQueue || androidBusy || deployBusy || gradleBusy || liveBusy)
      throw new Error("android-operation-in-progress");
    if (bootBusy) throw new Error("avd-boot-in-progress");
    if (managedEmulator) throw new Error("managed-emulator-already-active");
    bootBusy = true;
    const controller = new AbortController();
    bootAbort = controller;
    try {
      const folder = await selectRoot();
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk?.emulator) throw new Error("android-emulator-tool-missing");
      const emulator = sdk.emulator;
      const inspect = t("Inspect installed AVDs");
      if (
        (await vscode.window.showWarningMessage(
          t("Query local Android tools at {0}?", sdk.sdk),
          { modal: true },
          inspect,
        )) !== inspect
      )
        return;
      trusted();
      const avd = await vscode.window.showQuickPick(
        await listInstalledAvds(emulator, AbortSignal.timeout(15000)),
        { placeHolder: t("Select an installed AVD") },
      );
      if (!avd) return;
      const portText = await vscode.window.showInputBox({
        prompt: t("Even emulator console port (5554–5682)"),
        value: "5554",
        validateInput: (value) =>
          /^\d{4}$/.test(value) &&
          Number(value) >= 5554 &&
          Number(value) <= 5682 &&
          Number(value) % 2 === 0
            ? undefined
            : t("Choose a valid even console port"),
      });
      if (!portText) return;
      const managed = t("Managed emulator");
      const external = t("External emulator");
      const mode = await vscode.window.showQuickPick([managed, external], {
        placeHolder: t("Choose emulator ownership"),
      });
      if (!mode) return;
      const light = await chooseLight(
        t(
          "Emulator profile: light uses 2 GB of memory, no audio and no snapshot saving",
        ),
      );
      if (light === undefined) return;
      if (mode === managed) await checkGradleHost();
      const launch = t("Boot AVD");
      const message =
        mode === managed
          ? t(
              "Start {0} on port {1}, managed by Vivativo? Stop closes it without erasing its data.",
              avd,
              portText,
            )
          : t(
              "Boot {0} on port {1}? It remains an external emulator; cancellation only stops waiting.",
              avd,
              portText,
            );
      if (
        (await vscode.window.showWarningMessage(
          message,
          { modal: true },
          launch,
        )) !== launch
      )
        return;
      trusted();
      controller.signal.throwIfAborted();
      const current = await discoverSdk(folder.uri.fsPath);
      if (current?.emulator !== emulator || current?.adb !== sdk.adb)
        throw new Error("android-sdk-changed");
      controller.signal.throwIfAborted();
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: t("Vivativo: booting Android emulator"),
          cancellable: true,
        },
        async (_, token) => {
          const subscription = token.onCancellationRequested(() =>
            controller.abort(),
          );
          if (token.isCancellationRequested) controller.abort();
          try {
            bootRunning = (async () => {
              const adb = await realpath(sdk.adb);
              let identity: DeviceIdentity;
              if (mode === managed) {
                const resource = await bootManagedAvd(
                  emulator,
                  adb,
                  avd,
                  Number(portText),
                  controller.signal,
                  (line) => output.append(line),
                  windowsHelper,
                  light,
                );
                managedEmulator = resource;
                identity = resource.identity;
                void resource.process.exit.then(() => {
                  if (managedEmulator !== resource) return;
                  managedEmulator = undefined;
                  if (selectedDevice === identity) {
                    selectedDevice = undefined;
                    selectedAdb = undefined;
                    deviceRoot = undefined;
                  }
                  panel.refresh();
                });
                if (controller.signal.aborted) {
                  await resource.process.stop();
                  controller.signal.throwIfAborted();
                }
              } else {
                identity = await bootExistingAvd(
                  emulator,
                  adb,
                  avd,
                  Number(portText),
                  controller.signal,
                  light,
                );
              }
              selectedDevice = identity;
              deviceRoot = folder.uri.fsPath;
              selectedAdb = adb;
              output.appendLine(
                JSON.stringify({
                  ...identity,
                  ownership: mode === managed ? "managed" : "external",
                }),
              );
              void vscode.window.showInformationMessage(
                t("Emulator {0} is on and selected.", identity.avd),
              );
            })();
            await bootRunning;
          } finally {
            subscription.dispose();
            bootRunning = undefined;
          }
        },
      );
    } finally {
      bootBusy = false;
      bootAbort = undefined;
    }
  });
  command("android", async () => {
    trusted();
    if (androidQueue || androidBusy || deployBusy || gradleBusy)
      throw new Error("android-operation-in-progress");
    const folder = await selectRoot();
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk) throw new Error("android-sdk-missing");
    const query = t("Query devices");
    if (
      (await vscode.window.showWarningMessage(
        t("Query local ADB devices using {0}?", sdk.adb),
        { modal: true },
        query,
      )) !== query
    )
      return;
    trusted();
    const devices = await inventory(sdk.adb, AbortSignal.timeout(30000));
    knownDevices = devices.filter((device) => device.virtual);
    const items = devices
      .filter((d) => d.virtual && d.state === "device" && d.avd)
      .map((d) => ({
        label: d.avd!,
        description: d.serial,
        device: { serial: d.serial, avd: d.avd! },
      }));
    const chosen = await vscode.window.showQuickPick(items, {
      placeHolder: t("Choose an emulator for this workspace"),
    });
    if (!chosen) return;
    selectedDevice = chosen.device;
    deviceRoot = folder.uri.fsPath;
    selectedAdb = await realpath(sdk.adb);
    const selected = t(
      "Emulator {0} is selected. Open Live screen to see it.",
      chosen.device.avd,
    );
    output.appendLine(`${selected} (${chosen.device.serial})`);
    void vscode.window.showInformationMessage(selected);
  });
  command("buildAndroid", async () => {
    trusted();
    if (androidQueue || androidBusy || deployBusy)
      throw new Error("android-operation-in-progress");
    if (gradleBusy) throw new Error("gradle-build-in-progress");
    gradleBusy = true;
    try {
      const folder = await selectRoot();
      const selected = await vscode.window.showOpenDialog({
        defaultUri: folder.uri,
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: t("Select Gradle project"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const project = relative(folder.uri.fsPath, selected[0].fsPath) || ".";
      const task = await chooseAssembleTask(
        selected[0].fsPath,
        t("Gradle assemble task"),
        (value) =>
          validAssembleTask(value)
            ? undefined
            : t("Enter an explicit assemble task"),
      );
      if (!task) return;
      const plan = await prepareGradleBuild(folder.uri.fsPath, project, task);
      reports.show(
        detailsReport(
          t,
          t("Gradle build"),
          [
            [t("Task"), task],
            [t("Folder"), plan.cwd],
          ],
          plan,
        ),
      );
      output.appendLine(redact(JSON.stringify(plan)));
      await checkGradleHost();
      const approve = t("Approve Gradle build");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Run {0} in {1}? Gradle runs your project's code and may download dependencies. Check the details on screen and where the wrapper comes from.",
            task,
            plan.cwd,
          ),
          { modal: true },
          approve,
        )) !== approve
      )
        return;
      trusted();
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: t("Vivativo: building Android"),
          cancellable: true,
        },
        async (_, token) => {
          const controller = new AbortController();
          gradleAbort = controller;
          const subscription = token.onCancellationRequested(() =>
            controller.abort(),
          );
          if (token.isCancellationRequested) controller.abort();
          try {
            gradleRunning = runGradleBuild(
              folder.uri.fsPath,
              project,
              task,
              plan.digest,
              controller.signal,
              (line) => output.append(line),
              process.env,
              windowsHelper,
            );
            await gradleRunning;
            output.appendLine(t("Gradle build succeeded"));
            const install = panelLabels().actions.deployAndroid.name;
            void vscode.window
              .showInformationMessage(t("The app was built."), install)
              .then((picked) => {
                if (picked === install)
                  return vscode.commands.executeCommand(
                    "vivativo.deployAndroid",
                  );
              });
          } finally {
            gradleRunning = undefined;
            gradleAbort = undefined;
            subscription.dispose();
          }
        },
      );
    } finally {
      gradleBusy = false;
    }
  });
  command("deployAndroid", async () => {
    trusted();
    if (androidQueue || androidBusy || deployBusy || gradleBusy)
      throw new Error("android-operation-in-progress");
    deployBusy = true;
    try {
      const folder = await selectRoot();
      const identity = selectedDevice;
      if (!identity || deviceRoot !== folder.uri.fsPath)
        throw new Error("android-device-not-selected");
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk) throw new Error("android-sdk-missing");
      if ((await realpath(sdk.adb)) !== selectedAdb)
        throw new Error("android-sdk-changed");
      const candidates = await catalogApks(
        folder.uri.fsPath,
        AbortSignal.timeout(15000),
      );
      const browse = t("Browse for Gradle output metadata");
      const choice = await vscode.window.showQuickPick(
        [
          ...candidates.map((candidate) => ({
            label: candidate.applicationId + " / " + candidate.variant,
            description: candidate.metadataPath,
            path: candidate.metadataPath,
          })),
          { label: browse, description: "", path: "" },
        ],
        {
          placeHolder: t("Choose the app to install"),
        },
      );
      if (!choice) return;
      let path = choice.path;
      if (!path) {
        const metadata = await vscode.window.showOpenDialog({
          defaultUri: folder.uri,
          canSelectMany: false,
          filters: { [t("Gradle output metadata")]: ["json"] },
        });
        if (!metadata?.[0] || metadata[0].scheme !== "file") return;
        path = relative(folder.uri.fsPath, metadata[0].fsPath);
      }
      const artifact = await resolveApk(folder.uri.fsPath, path);
      const install = t("Install and launch");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Install {0} ({1}) from {2} on {3} ({4}) using install -r and launch it? Existing application data is not intentionally removed.",
            artifact.applicationId,
            artifact.variant,
            path,
            identity.avd,
            identity.serial,
          ),
          { modal: true },
          install,
        )) !== install
      )
        return;
      trusted();
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: t("Vivativo: deploying to Android"),
          cancellable: true,
        },
        async (_, token) => {
          const controller = new AbortController();
          const subscription = token.onCancellationRequested(() =>
            controller.abort(),
          );
          try {
            if ((await realpath(sdk.adb)) !== selectedAdb)
              throw new Error("android-sdk-changed");
            await verifyDevice(sdk.adb, identity, controller.signal);
            const current = await resolveApk(folder.uri.fsPath, path);
            if (JSON.stringify(current) !== JSON.stringify(artifact))
              throw new Error("apk-metadata-changed");
            const result = await deployApk(
              folder.uri.fsPath,
              sdk.adb,
              identity,
              path,
              controller.signal,
              undefined,
              (line) => output.appendLine(line),
            );
            output.appendLine(JSON.stringify(result));
            void vscode.window.showInformationMessage(
              t("App installed and opened on {0}.", identity.avd),
            );
          } finally {
            subscription.dispose();
          }
        },
      );
    } finally {
      deployBusy = false;
    }
  });
  let navigationBusy = false;
  command("androidNavigate", async () => {
    trusted();
    if (navigationBusy) throw new Error("android-navigation-in-progress");
    navigationBusy = true;
    try {
      const folder = await selectRoot();
      const identity = selectedDevice;
      const adb = selectedAdb;
      if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
        throw new Error("android-device-not-selected");
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk || (await realpath(sdk.adb)) !== adb)
        throw new Error("android-sdk-changed");
      const choices: { label: string; action: Navigation }[] = [
        { label: t("Back"), action: "back" },
        { label: t("Home"), action: "home" },
        { label: t("Recent apps"), action: "overview" },
      ];
      const choice = await vscode.window.showQuickPick(choices, {
        placeHolder: t("Select Android navigation action"),
      });
      if (!choice) return;
      const approve = t("Send navigation key");
      if (
        (await vscode.window.showWarningMessage(
          t("Send {0} to emulator {1}?", choice.label, identity.avd),
          { modal: true },
          approve,
        )) !== approve
      )
        return;
      await navigateAndroid(
        adb,
        identity,
        choice.action,
        AbortSignal.timeout(15000),
        async () => {
          trusted();
          if (
            selectedDevice !== identity ||
            deviceRoot !== folder.uri.fsPath ||
            selectedAdb !== adb ||
            (await realpath(sdk.adb)) !== adb
          )
            throw new Error("android-selection-changed");
        },
      );
      output.appendLine(t("Navigation key sent to {0}", identity.avd));
    } finally {
      navigationBusy = false;
    }
  });
  command("androidExternalViewer", async () => {
    if (externalViewerAbort) {
      externalViewerAbort.abort();
      await externalViewer?.stop();
      return;
    }
    trusted();
    const folder = await selectRoot();
    const identity = selectedDevice;
    const adb = selectedAdb;
    if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
      throw new Error("android-device-not-selected");
    const selected = await vscode.window.showOpenDialog({
      canSelectMany: false,
      openLabel: t("Select your installed scrcpy program"),
    });
    if (!selected?.[0] || selected[0].scheme !== "file") return;
    const viewer = await resolveViewer(selected[0].fsPath);
    const open = t("Open external viewer");
    if (
      (await vscode.window.showWarningMessage(
        t(
          "Run {0} to view and control {1}? It is your program with its own features and permissions. Run this command again to close it.",
          viewer,
          identity.avd,
        ),
        { modal: true },
        open,
      )) !== open
    )
      return;
    trusted();
    if (selectedDevice !== identity || selectedAdb !== adb)
      throw new Error("android-selection-changed");
    if (externalViewerAbort) return;
    const controller = new AbortController();
    externalViewerAbort = controller;
    try {
      const owned = await startExternalViewer(
        viewer,
        adb,
        identity,
        controller.signal,
        (line) => output.append(line),
        windowsHelper,
      );
      externalViewer = owned;
      void owned.exit.then(() => {
        if (externalViewer !== owned) return;
        externalViewer = undefined;
        externalViewerAbort = undefined;
      });
    } catch (error) {
      externalViewerAbort = undefined;
      throw error;
    }
  });
  command("androidLiveView", async () => {
    trusted();
    if (liveBusy || snapshotAbort) throw new Error("live-preview-in-progress");
    snapshotPanel?.dispose();
    liveBusy = true;
    let retry = false;
    let fallback = false;
    let external = false;
    try {
      const folder = await selectRoot();
      const identity = selectedDevice;
      const adb = selectedAdb;
      if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
        throw new Error("android-device-not-selected");
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk || (await realpath(sdk.adb)) !== adb)
        throw new Error("android-sdk-changed");
      const selected = await vscode.window.showOpenDialog({
        canSelectMany: false,
        openLabel: t("Select pinned scrcpy 5.0.1 server"),
      });
      const uri = selected?.[0];
      if (!uri || uri.scheme !== "file") return;
      const bytes = await readBoundedFile(
        dirname(uri.fsPath),
        basename(uri.fsPath),
        SCRCPY_PIN.serverBytes,
      );
      assertPinnedServer(bytes);
      const mode = await vscode.window.showQuickPick(
        [
          { label: t("Read-only video"), interactive: false },
          { label: t("Interactive touch"), interactive: true },
        ],
        { placeHolder: t("Choose how to use the live screen") },
      );
      if (!mode) return;
      const duration = await vscode.window.showQuickPick(
        LIVE_VIEW_DURATIONS.map((seconds) => ({
          label: t("{0} minutes", seconds / 60),
          seconds,
        })),
        { placeHolder: t("Choose how long the live screen lasts") },
      );
      if (!duration) return;
      const light = await chooseLight(
        t("Video quality: light is 800 px, 20 fps and 2 Mbit/s"),
      );
      if (light === undefined) return;
      const approve = mode.interactive
        ? t("Start interactive live screen")
        : t("Start read-only live screen");
      if (
        (await vscode.window.showWarningMessage(
          mode.interactive
            ? t(
                "Mirror and control {0} for up to {1} minutes? Touch, navigation and typing, including accented letters, act on this emulator. No recording or clipboard is enabled.",
                identity.avd,
                duration.seconds / 60,
              )
            : t(
                "Mirror {0} for up to {1} minutes? The display may contain sensitive data. No recording or control is enabled.",
                identity.avd,
                duration.seconds / 60,
              ),
          { modal: true },
          approve,
        )) !== approve
      )
        return;
      trusted();
      if (
        selectedDevice !== identity ||
        deviceRoot !== folder.uri.fsPath ||
        selectedAdb !== adb ||
        (await realpath(sdk.adb)) !== adb
      )
        throw new Error("android-selection-changed");
      const guard = () => {
        trusted();
        if (
          selectedDevice !== identity ||
          deviceRoot !== folder.uri.fsPath ||
          selectedAdb !== adb
        )
          throw new Error("android-selection-changed");
      };
      const controller = new AbortController();
      liveAbort = controller;
      liveRunning = showLivePreview(
        adb,
        identity,
        bytes,
        controller,
        mode.interactive ? guard : undefined,
        (metrics) => {
          output.appendLine(
            "Android Live View metrics: " + JSON.stringify(metrics),
          );
        },
        duration.seconds,
        guard,
        light ? "light" : "standard",
      );
      panel.refresh();
      await liveRunning;
    } catch (error) {
      if (!canOfferSnapshot(error)) throw error;
      const again = t("Retry live screen");
      const capture = t("Capture read-only snapshot");
      output.appendLine(redact(String(error)));
      const viewer = t("Open external viewer");
      const choice = await vscode.window.showWarningMessage(
        t("The live screen ended. Start it again or take a picture."),
        ...(canOfferPreviewRetry(error)
          ? [again, viewer, capture]
          : [viewer, capture]),
      );
      retry = choice === again;
      fallback = choice === capture;
      external = choice === viewer;
    } finally {
      liveRunning = undefined;
      liveAbort = undefined;
      liveBusy = false;
    }
    if (retry) await vscode.commands.executeCommand("vivativo.androidLiveView");
    if (fallback)
      await vscode.commands.executeCommand("vivativo.androidSnapshot");
    if (external && !externalViewerAbort)
      await vscode.commands.executeCommand("vivativo.androidExternalViewer");
  });
  command("androidSaveScreenshot", async () => {
    trusted();
    const folder = await selectRoot();
    const identity = selectedDevice;
    const adb = selectedAdb;
    if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
      throw new Error("android-device-not-selected");
    const save = t("Save screenshot");
    if (
      (await vscode.window.showWarningMessage(
        t(
          "Save a screenshot of {0} ({1}) in its Pictures/Vivativo folder?",
          identity.avd,
          identity.serial,
        ),
        { modal: true },
        save,
      )) !== save
    )
      return;
    trusted();
    if (selectedDevice !== identity || selectedAdb !== adb)
      throw new Error("android-selection-changed");
    const saved = await saveScreenshotOnDevice(
      adbScreenshotDevice(adb, identity),
      new Date(),
      new AbortController().signal,
    );
    output.appendLine(JSON.stringify({ ...identity, screenshot: saved.path }));
    void vscode.window.showInformationMessage(
      saved.indexed
        ? t("Screenshot saved on the emulator: {0}", saved.path)
        : t(
            "Screenshot saved on the emulator: {0}. The gallery may not list it yet.",
            saved.path,
          ),
    );
  });
  command("androidSnapshot", async () => {
    trusted();
    if (snapshotAbort || liveBusy) throw new Error("android-preview-busy");
    const controller = new AbortController();
    snapshotAbort = controller;
    try {
      const folder = await selectRoot();
      const identity = selectedDevice;
      const adb = selectedAdb;
      if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
        throw new Error("android-device-not-selected");
      const approve = t("Capture read-only snapshot");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Capture one screen image from {0}? It may contain sensitive data.",
            identity.avd,
          ),
          { modal: true },
          approve,
        )) !== approve
      )
        return;
      const guard = () => {
        trusted();
        controller.signal.throwIfAborted();
        if (
          selectedDevice !== identity ||
          selectedAdb !== adb ||
          deviceRoot !== folder.uri.fsPath
        )
          throw new Error("android-selection-changed");
      };
      guard();
      const sdk = await discoverSdk(folder.uri.fsPath);
      if (!sdk || (await realpath(sdk.adb)) !== adb)
        throw new Error("android-sdk-changed");
      guard();
      const bytes = await captureScreenshot(adb, identity, controller.signal);
      guard();
      snapshotPanel?.dispose();
      const panel = vscode.window.createWebviewPanel(
        "vivativo.androidSnapshot",
        t("Android snapshot"),
        vscode.ViewColumn.Beside,
        { enableScripts: false, localResourceRoots: [] },
      );
      snapshotPanel = panel;
      panel.onDidDispose(() => {
        if (snapshotPanel === panel) snapshotPanel = undefined;
      });
      panel.webview.html = snapshotHtml(
        randomBytes(16).toString("hex"),
        bytes,
        t("Android snapshot"),
      );
    } finally {
      snapshotAbort = undefined;
    }
  });
  /** The selected emulator, an application ID and consent to read its logs. */
  const approveAppLogs = async (
    action: string,
    question: (applicationId: string, avd: string) => string,
  ) => {
    trusted();
    const folder = await selectRoot();
    const identity = selectedDevice;
    const adb = selectedAdb;
    if (!identity || !adb || deviceRoot !== folder.uri.fsPath)
      throw new Error("android-device-not-selected");
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk || (await realpath(sdk.adb)) !== adb)
      throw new Error("android-sdk-changed");
    const applicationId = await vscode.window.showInputBox({
      prompt: t("Running Android application ID"),
      placeHolder: "com.example.app",
      validateInput: (value) =>
        validApplicationId(value)
          ? undefined
          : t("Enter a valid Android application ID"),
    });
    if (!applicationId) return;
    if (
      (await vscode.window.showWarningMessage(
        question(applicationId, identity.avd),
        { modal: true },
        action,
      )) !== action
    )
      return;
    const assertSelected = async () => {
      trusted();
      if (
        selectedDevice !== identity ||
        deviceRoot !== folder.uri.fsPath ||
        selectedAdb !== adb ||
        (await realpath(sdk.adb)) !== adb
      )
        throw new Error("android-selection-changed");
    };
    await assertSelected();
    return { adb, identity, applicationId, assertSelected };
  };
  command("androidLogcat", async () => {
    const approved = await approveAppLogs(
      t("Capture app logs"),
      (applicationId, avd) =>
        t(
          "Read up to 200 recent log lines for {0} on {1}? Logs may contain sensitive data; redaction is best effort.",
          applicationId,
          avd,
        ),
    );
    if (!approved) return;
    const { adb, identity, applicationId, assertSelected } = approved;
    const lines = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: t("Vivativo: reading application logs"),
        cancellable: true,
      },
      async (_, token) => {
        const controller = new AbortController();
        const subscription = token.onCancellationRequested(() =>
          controller.abort(),
        );
        if (token.isCancellationRequested) controller.abort();
        try {
          return await readAppLogcat(
            adb,
            identity,
            applicationId,
            controller.signal,
          );
        } finally {
          subscription.dispose();
        }
      },
    );
    await assertSelected();
    output.appendLine(
      t("Application log snapshot: {0} ({1})", applicationId, identity.avd),
    );
    for (const line of lines) output.appendLine(line);
    output.show();
  });
  command("androidFollowLogcat", async () => {
    if (logcatAbort) {
      logcatAbort.abort();
      return;
    }
    const approved = await approveAppLogs(
      t("Follow app logs"),
      (applicationId, avd) =>
        t(
          "Show the live log of {0} on {1} until you run this command again? Logs may contain sensitive data; redaction is best effort.",
          applicationId,
          avd,
        ),
    );
    if (!approved || logcatAbort) return;
    const { adb, identity, applicationId } = approved;
    const controller = new AbortController();
    logcatAbort = controller;
    logcatChannel ??= vscode.window.createOutputChannel("Vivativo Logcat");
    const channel = logcatChannel;
    channel.appendLine(`— ${applicationId} (${identity.avd}) —`);
    channel.show(true);
    // The command returns while the stream continues; running it again stops it.
    void followAppLogcat(
      adb,
      identity,
      applicationId,
      controller.signal,
      (line) => channel.appendLine(line),
    )
      .then((reason) => {
        channel.appendLine(
          reason === "app-exited"
            ? t(
                "The app closed. Use Install and open app, or get the recent messages to find the cause.",
              )
            : reason === "disconnected"
              ? t("The log connection closed.")
              : t("Live log stopped."),
        );
      })
      .catch((error: unknown) => {
        const problem = describeError(error);
        channel.appendLine(
          `${t(problem.message)} ${t(problem.action)} (${problem.code})`,
        );
      })
      .finally(() => {
        if (logcatAbort === controller) logcatAbort = undefined;
      });
  });
  command("web", async () => {
    await ensureApproved();
    const urls = Object.values(manifest?.services ?? {}).flatMap((spec) =>
      spec.url ? [spec.url] : [],
    );
    const url = await vscode.window.showQuickPick(urls, {
      placeHolder: t("Choose which web page to open"),
    });
    if (!url) return;
    const inside = t("Preview inside VS Code");
    const browser = t("Open in browser");
    const target = await vscode.window.showQuickPick([inside, browser], {
      placeHolder: t("Choose where to open it"),
    });
    if (!target) return;
    await ensureApproved();
    const openBrowser = () => vscode.env.openExternal(vscode.Uri.parse(url));
    if (target === browser) {
      await openBrowser();
      return;
    }
    const verdict = await inspectFrameTarget(url, AbortSignal.timeout(10000));
    if (!verdict.embeddable) {
      const reasons = {
        "refuses-framing": t("The page does not allow being embedded."),
        unreachable: t("The page did not respond."),
        "leaves-origin": t("The page redirects to a different address."),
      };
      if (
        (await vscode.window.showWarningMessage(
          reasons[verdict.reason],
          browser,
        )) === browser
      )
        await openBrowser();
      return;
    }
    const preview = vscode.window.createWebviewPanel(
      "vivativo.webPreview",
      t("Web preview: {0}", new URL(url).host),
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        localResourceRoots: [],
        retainContextWhenHidden: true,
      },
    );
    ctx.subscriptions.push(preview);
    preview.webview.onDidReceiveMessage((value: unknown) => {
      if (webPreviewMessage(value)) void openBrowser();
    });
    preview.webview.html = webPreviewHtml(
      randomBytes(16).toString("hex"),
      verdict.url,
      {
        reload: t("Reload"),
        browser,
        hint: t(
          "If the page stays blank, open it in the browser. Sign-in and some browser features may not work inside the preview.",
        ),
        frame: t("Application preview"),
      },
    );
  });
  command("toggleReload", async () => {
    if (auto) {
      clearWatch();
      await reloadQueue?.drain();
      reloadQueue = undefined;
      return;
    }
    await ensureApproved();
    if (!root || !manifest || !session) return;
    await reloadQueue?.drain();
    const active = session;
    const base = root;
    const specs = Object.entries(manifest.services).filter(([id, spec]) =>
      Boolean(spec.watch && active.states.has(id)),
    );
    reloadControl = new ReloadControl();
    const control = reloadControl;
    const queue = new ReloadCoordinator(
      async (id, paths) => {
        await ensureApproved();
        if (!auto || session !== active) return;
        const elapsedMs = await control.measure(id, async () => {
          await active.restart(id);
          return active.states.get(id)?.phase !== "degraded";
        });
        output.appendLine(
          JSON.stringify({ reload: id, changes: paths.length, elapsedMs }),
        );
        panel.refresh();
      },
      (error) => {
        clearWatch();
        output.appendLine(redact(String(error)));
      },
    );
    reloadQueue = queue;
    watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(base, "**/*"),
    );
    const accept = (uri: vscode.Uri) => {
      if (!auto || uri.scheme !== "file") return;
      const workspacePath = relative(base, uri.fsPath);
      if (!normalizeReloadPath(workspacePath)) return;
      if (changeKind(workspacePath) === "review") {
        clearWatch();
        output.appendLine(t("Reload paused: review changes"));
        return;
      }
      for (const [id, spec] of specs) {
        const path = relative(join(base, spec.cwd), uri.fsPath);
        const impact = serviceImpact(spec, path);
        if (impact === "review") {
          clearWatch();
          output.appendLine(t("Reload paused: review changes"));
          return;
        }
        if (impact === "restart") {
          if (control.accept(id, path)) queue.push(id, path);
          else panel.refresh();
        }
        if (impact === "hmr")
          output.appendLine(t("Native HMR delegated: {0}", id));
      }
    };
    watcher.onDidChange(accept);
    watcher.onDidCreate(accept);
    watcher.onDidDelete(accept);
    auto = true;
  });
  command("serviceReload", async () => {
    const queue = reloadQueue;
    const active = session;
    if (!auto || !queue || !active) throw new Error("reload-not-active");
    const picked = await vscode.window.showQuickPick(
      [...active.states.keys()]
        .filter((id) => active.manifestHasWatch(id))
        .map((id) => ({ label: id, description: reloadSummary(id) })),
      { placeHolder: t("Pause or resume reload for a service") },
    );
    if (!picked || reloadQueue !== queue) return;
    if (!reloadControl.metrics(picked.label).paused) {
      reloadControl.pause(picked.label);
      return;
    }
    // Held changes are applied once.
    for (const path of reloadControl.resume(picked.label))
      queue.push(picked.label, path);
  });
  command("androidSmartReload", async () => {
    trusted();
    if (androidQueue || androidStopping) {
      await stopAndroidReload();
      return;
    }
    if (androidBusy || gradleBusy || deployBusy || bootBusy)
      throw new Error("android-operation-in-progress");
    androidBusy = true;
    try {
      const folder = await selectRoot();
      const base = folder.uri.fsPath;
      const identity = selectedDevice;
      const adb = selectedAdb;
      if (!identity || !adb || deviceRoot !== base)
        throw new Error("android-device-not-selected");
      const selected = await vscode.window.showOpenDialog({
        defaultUri: folder.uri,
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: t("Select Gradle project"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const project = relative(base, selected[0].fsPath) || ".";
      const task = await chooseAssembleTask(
        selected[0].fsPath,
        t("Debug assemble task for Android auto-update"),
        (value) => {
          try {
            reloadVariant(value);
            return undefined;
          } catch {
            return t("Enter an explicit module debug assemble task");
          }
        },
      );
      if (!task) return;
      const variant = reloadVariant(task).variant;
      const candidates = await catalogApks(base, AbortSignal.timeout(15000));
      const chosen = await vscode.window.showQuickPick(
        candidates
          .filter((candidate) => candidate.variant === variant)
          .map((candidate) => ({
            label: candidate.applicationId + " / " + candidate.variant,
            description: candidate.metadataPath,
            path: candidate.metadataPath,
          })),
        { placeHolder: t("Select existing debug APK metadata") },
      );
      if (!chosen) return;
      const suggested = await suggestReloadModules(
        base,
        project,
        reloadVariant(task).module,
      );
      const extra = await vscode.window.showInputBox({
        prompt: suggested.length
          ? t(
              "Additional Android modules detected from Gradle files; review them",
            )
          : t("Additional Android modules (comma-separated, optional)"),
        value: suggested.join(","),
        placeHolder: "core/ui,feature/login",
        validateInput: (value) => {
          try {
            parseReloadModules(value);
          } catch {
            return t("Enter valid relative module paths");
          }
        },
      });
      if (extra === undefined) return;
      const plan = await prepareAndroidReload(
        base,
        project,
        task,
        chosen.path,
        parseReloadModules(extra),
      );
      reports.show(
        detailsReport(
          t,
          t("Android auto-update"),
          [
            [t("Task"), task],
            [t("App"), plan.artifact.applicationId],
            [t("Emulator"), identity.avd],
            [
              t("Watched folders"),
              [plan.sourceModule, ...plan.reviewedModules.sources].join(", "),
            ],
          ],
          plan,
        ),
      );
      output.appendLine(redact(JSON.stringify(plan)));
      await checkGradleHost();
      const enable = t("Turn on Android auto-update");
      if (
        (await vscode.window.showWarningMessage(
          t(
            "Build {0} and reinstall {1} on {2} after changes in {3}? Gradle runs project code. Installation uses install -r. Configuration changes or failures pause reload.",
            task,
            plan.artifact.applicationId,
            identity.avd,
            [plan.sourceModule, ...plan.reviewedModules.sources].join(", "),
          ),
          { modal: true },
          enable,
        )) !== enable
      )
        return;
      const guard = async () => {
        trusted();
        if (
          selectedDevice !== identity ||
          selectedAdb !== adb ||
          deviceRoot !== base ||
          !vscode.workspace.workspaceFolders?.some(
            (item) => item.uri.fsPath === base,
          )
        )
          throw new Error("android-selection-changed");
        const sdk = await discoverSdk(base);
        if (!sdk || (await realpath(sdk.adb)) !== adb)
          throw new Error("android-sdk-changed");
      };
      await guard();
      await verifyDevice(adb, identity, AbortSignal.timeout(15000));
      const controller = new AbortController();
      const queue = new ReloadCoordinator(
        async (_, changes) => {
          androidState = t("Building Android");
          panel.refresh();
          const started = performance.now();
          try {
            await runAndroidReload(
              base,
              adb,
              identity,
              plan,
              controller.signal,
              guard,
              (line) => output.append(line),
              undefined,
              windowsHelper,
            );
          } catch (error) {
            if (!keepsPreviousApplication(error) || controller.signal.aborted)
              throw error;
            // Nothing was installed; the next change builds again.
            androidState = t(
              "Build failed: the emulator still runs the previous version",
            );
            output.appendLine(androidState);
            panel.refresh();
            void vscode.window.showWarningMessage(androidState);
            return;
          }
          androidState = t("Android application updated");
          output.appendLine(
            JSON.stringify({
              reload: "android",
              changes: changes.length,
              elapsedMs: Math.round(performance.now() - started),
            }),
          );
          panel.refresh();
        },
        (error) => {
          output.appendLine(redact(String(error)));
          void stopAndroidReload().then(() => {
            androidState = t("Reload failed; review Android state");
            panel.refresh();
          });
        },
        800,
      );
      androidQueue = queue;
      androidAbort = controller;
      androidWatcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(base, "**/*"),
      );
      const accept = (uri: vscode.Uri) => {
        if (uri.scheme !== "file" || controller.signal.aborted) return;
        const path = relative(base, uri.fsPath);
        const impact = androidImpact(
          path,
          plan.sourceModule,
          plan.reviewedModules.sources,
        );
        if (impact === "source") queue.push("android", path);
        if (impact === "review") {
          output.appendLine(t("Reload paused: review changes"));
          void stopAndroidReload();
        }
      };
      androidWatcher.onDidChange(accept);
      androidWatcher.onDidCreate(accept);
      androidWatcher.onDidDelete(accept);
      androidState = t("Watching Android source");
    } finally {
      androidBusy = false;
    }
  });
  if (launcher.visible) panel.show();
}
export async function deactivate() {
  await cleanup();
}
