import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { realpath } from "node:fs/promises";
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
import { androidDoctor, type CheckId } from "../../adapter-android/src/doctor";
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
  getTreeItem(item: vscode.TreeItem): vscode.TreeItem {
    return item;
  }
  getChildren(): vscode.TreeItem[] {
    const label = vscode.l10n.t("Open Vivativo Control Panel");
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
async function load(root: string) {
  for (const name of ["vivativo.yaml", "vivativo.json"]) {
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
  const launcher = vscode.window.createTreeView("vivativo.services", {
    treeDataProvider: new Launcher(),
  });
  const status = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
  );
  status.text = "Vivativo: " + vscode.l10n.t("idle");
  status.command = "vivativo.openControlPanel";
  status.show();
  ctx.subscriptions.push(output, launcher, status);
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
        ? vscode.l10n.t("reload paused ({0} changes held)", metrics.held)
        : vscode.l10n.t("watching"),
      metrics.lastMs === undefined
        ? ""
        : vscode.l10n.t(
            "last {0} ms, average {1} ms",
            metrics.lastMs,
            metrics.averageMs!,
          ),
      metrics.failures ? vscode.l10n.t("{0} failed", metrics.failures) : "",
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
      vscode.l10n.t("Free memory: {0} of {1} MB", value.freeMb, value.totalMb),
      value.cpuPercent === undefined
        ? ""
        : vscode.l10n.t("CPU: {0}%", value.cpuPercent),
      value.pressure === "high"
        ? vscode.l10n.t(
            "High load: choose the light profile for the emulator and Live View.",
          )
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
  const phaseNames = (phase: string) =>
    ({
      idle: vscode.l10n.t("idle"),
      starting: vscode.l10n.t("starting"),
      "waiting-ready": vscode.l10n.t("waiting for readiness"),
      ready: vscode.l10n.t("ready"),
      degraded: vscode.l10n.t("degraded"),
      reloading: vscode.l10n.t("reloading"),
      stopping: vscode.l10n.t("stopping"),
      stopped: vscode.l10n.t("stopped"),
      failed: vscode.l10n.t("failed"),
    })[phase] ?? phase;
  const problemText = (error: string | undefined) => {
    if (!error) return "";
    const problem = describeError(new Error(error));
    return problem.code === "unexpected-error"
      ? error
      : `${vscode.l10n.t(problem.message)} (${problem.code})`;
  };
  let knownDevices: { serial: string; state: string; avd?: string }[] = [];
  const deviceTexts = () =>
    knownDevices.map((device) =>
      [
        `${device.avd ?? vscode.l10n.t("unnamed")} (${device.serial})`,
        device.state,
        selectedDevice?.serial === device.serial
          ? vscode.l10n.t("selected")
          : "",
        managedEmulator?.identity.serial === device.serial
          ? vscode.l10n.t("Managed emulator")
          : vscode.l10n.t("External emulator"),
      ]
        .filter(Boolean)
        .join(" · "),
    );
  const activeViews = () =>
    [
      liveAbort ? vscode.l10n.t("Embedded Live View is streaming") : "",
      externalViewer ? vscode.l10n.t("External viewer window is open") : "",
      logcatAbort ? vscode.l10n.t("Live application log is following") : "",
    ].filter(Boolean);
  const panel = new ControlPanel(() => ({
    trusted: vscode.workspace.isTrusted,
    workspace: root ?? vscode.workspace.name ?? "",
    device: selectedDevice
      ? selectedDevice.avd +
        " (" +
        selectedDevice.serial +
        ") · " +
        (managedEmulator?.identity === selectedDevice
          ? vscode.l10n.t("Managed emulator")
          : vscode.l10n.t("External emulator"))
      : "",
    profile: session ? (profile ?? "") : "",
    reload: auto,
    androidReload: androidState,
    services: [...(session?.states.entries() ?? [])].map(([name, state]) => {
      const needs =
        lastSession?.manifest.services[name]?.dependsOn.map(
          (dependency) => dependency.service,
        ) ?? [];
      return {
        name: serviceName(name),
        phase: phaseNames(state.phase),
        ownership:
          state.ownership === "managed"
            ? vscode.l10n.t("started by Vivativo")
            : state.ownership === "external"
              ? vscode.l10n.t("external")
              : "",
        reload: reloadSummary(name),
        dependsOn: needs.length
          ? vscode.l10n.t("depends on {0}", needs.join(", "))
          : "",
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
    const standard = { label: vscode.l10n.t("Standard"), light: false };
    const light = { label: vscode.l10n.t("Light"), light: true };
    const picked = await vscode.window.showQuickPick(
      resources().pressure === "high" ? [light, standard] : [standard, light],
      { placeHolder },
    );
    return picked?.light;
  };
  const openFromSidebar = () => {
    panel.show();
    void vscode.commands
      .executeCommand("workbench.action.closeSidebar")
      .then(undefined, () => {});
  };
  ctx.subscriptions.push(
    panel,
    vscode.commands.registerCommand("vivativo.openControlPanel", () =>
      panel.show(),
    ),
    launcher.onDidChangeVisibility(({ visible }) => {
      if (visible) openFromSidebar();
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
      androidState = vscode.l10n.t("Paused");
      panel.refresh();
    })();
    return androidStopping;
  };
  const refresh = () => {
    panel.refresh();
    const states = [...(session?.states.values() ?? [])];
    status.text =
      "Vivativo: " +
      vscode.l10n.t(
        "{0}/{1} ready",
        states.filter((s) => s.phase === "ready").length,
        states.length,
      );
  };
  const confirmMigration = async (request: MigrationRequest) => {
    const run = vscode.l10n.t("Run migration");
    return (
      (await vscode.window.showWarningMessage(
        vscode.l10n.t("Run migration {0}?", request.service),
        {
          modal: true,
          detail: [
            vscode.l10n.t("Command: {0}", JSON.stringify(request.command)),
            vscode.l10n.t("Folder: {0}", request.cwd),
            vscode.l10n.t(
              "Declared databases: {0}",
              request.databases.join(", ") || vscode.l10n.t("none"),
            ),
            vscode.l10n.t(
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
          const show = vscode.l10n.t("Show output");
          void vscode.window
            .showErrorMessage(
              `Vivativo: ${vscode.l10n.t(problem.message)} ${vscode.l10n.t(problem.action)} (${problem.code})`,
              show,
            )
            .then((picked) => {
              if (picked === show) output.show();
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
    for (const identity of workspaceIdentities(
      folders.map((folder) => folder.uri.fsPath),
    ))
      output.appendLine(
        JSON.stringify(
          {
            workspace: identity.label,
            id: identity.id,
            detections: await scan(identity.path),
          },
          null,
          2,
        ),
      );
    output.show();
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
      vscode.l10n.t(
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
    const other = vscode.l10n.t("Type another task");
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
      { placeHolder: vscode.l10n.t("Select profile") },
    );
    if (!selected) return;
    const plan = await review(
      folder.uri.fsPath,
      data.manifest,
      selected,
      data.source,
    );
    output.appendLine(
      redact(
        JSON.stringify(
          {
            root: folder.uri.fsPath,
            profile: selected,
            order: plan.order,
            windowsExecutables: Object.fromEntries(plan.windowsExecutables),
            services: data.manifest.services,
          },
          null,
          2,
        ),
      ),
    );
    output.show();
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
      const start = vscode.l10n.t("Approve and start");
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t(
          "Execute reviewed commands in {0}? Review the Vivativo output first.",
          p.folder.name,
        ) +
          (recipients.length
            ? "\n\n" +
              vscode.l10n.t(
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
            output.appendLine(
              vscode.l10n.t("The log file could not be written"),
            ),
          )
        : undefined;
      if (logFile)
        output.appendLine(
          vscode.l10n.t(
            "Service logs are also written to {0}",
            ctx.logUri.fsPath,
          ),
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
    const id = await vscode.window.showQuickPick([...session.states.keys()]);
    if (id && session) {
      await ensureApproved();
      await session.restart(id);
    }
  });
  command("serviceLogs", async () => {
    const run = lastSession?.run;
    if (!run) throw new Error("plan-missing");
    const all = vscode.l10n.t("All services");
    const picked = await vscode.window.showQuickPick(
      [all, ...run.states.keys()],
      { placeHolder: vscode.l10n.t("Choose which service logs to open") },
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
      { placeHolder: vscode.l10n.t("Choose the Compose service") },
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
    const download = vscode.l10n.t("Download image");
    if (
      (await vscode.window.showWarningMessage(
        vscode.l10n.t(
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
        title: vscode.l10n.t("Downloading Compose image"),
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
      vscode.l10n.t("Image downloaded. Start the workspace again."),
    );
  });
  command("inspectDatabase", async () => {
    trusted();
    const folder = await selectRoot();
    const base = await realpath(folder.uri.fsPath);
    const sqlite = vscode.l10n.t("Open a SQLite file…");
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
      { placeHolder: vscode.l10n.t("Choose a database to inspect") },
    );
    if (!picked) return;
    let title: string;
    let names: string[];
    let truncated: boolean;
    if (picked === sqlite) {
      const selected = await vscode.window.showOpenDialog({
        defaultUri: folder.uri,
        canSelectMany: false,
        openLabel: vscode.l10n.t("Inspect SQLite file"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const schema = await sqliteSchema(selected[0].fsPath);
      title = basename(selected[0].fsPath);
      names = schema.objects.map((item) => `${item.type}: ${item.name}`);
      truncated = schema.truncated;
    } else {
      const { binding } = services.find((item) => item.id === picked)!;
      const vault = new CredentialVault(ctx.secrets, ctx.workspaceState, base);
      const read = vscode.l10n.t("Read structure");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
          vscode.l10n.t("Structure of {0}", title),
          "",
          ...(names.length ? names : [vscode.l10n.t("No objects found")]),
          ...(truncated ? ["", vscode.l10n.t("The list was shortened.")] : []),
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
      vscode.l10n.t(
        "Review the report before sharing it; redaction is best effort.",
      ),
    );
  });
  command("doctor", async () => {
    const folder = await selectRoot();
    const labels: Record<CheckId, string> = {
      sdk: vscode.l10n.t("Android SDK"),
      emulator: vscode.l10n.t("Emulator tool"),
      commandLineTools: vscode.l10n.t("Command-line tools"),
      jdk: vscode.l10n.t("JDK"),
      systemImages: vscode.l10n.t("System images"),
      virtualDevices: vscode.l10n.t("Virtual devices"),
      connectedDevices: vscode.l10n.t("Connected devices"),
      acceleration: vscode.l10n.t("Hardware acceleration"),
    };
    const checks = await androidDoctor(
      folder.uri.fsPath,
      { runTools: vscode.workspace.isTrusted },
      AbortSignal.timeout(60000),
    );
    output.appendLine(
      `Vivativo Doctor — ${process.platform} ${process.arch}, VS Code ${vscode.version}`,
    );
    for (const check of checks) {
      const mark = { ok: "✓", problem: "✗", skipped: "–" }[check.status];
      output.appendLine(
        `${mark} ${labels[check.id]}${check.detail ? ": " + check.detail : ""}`,
      );
      if (check.code) {
        const problem = describeError(new Error(check.code));
        output.appendLine(
          `    ${vscode.l10n.t(problem.message)} ${vscode.l10n.t(problem.action)} (${problem.code})`,
        );
      }
    }
    output.show();
  });
  command("androidImages", async () => {
    trusted();
    const folder = await selectRoot();
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk) throw new Error("android-sdk-missing");
    const min = await vscode.window.showInputBox({
      prompt: vscode.l10n.t("Minimum Android API level required by project"),
      value: "21",
      validateInput: (value) =>
        /^[1-9]\d{0,2}$/.test(value)
          ? undefined
          : vscode.l10n.t("Enter an API level from 1 to 999"),
    });
    if (!min) return;
    const abi = await vscode.window.showQuickPick(
      ["x86_64", "arm64-v8a", "x86"],
      { placeHolder: vscode.l10n.t("Choose emulator image ABI") },
    );
    if (!abi) return;
    const all = vscode.l10n.t("Any supported image flavor");
    const play = vscode.l10n.t("Google Play images only");
    const flavor = await vscode.window.showQuickPick([all, play]);
    if (!flavor) return;
    trusted();
    const images = await installedSystemImages(
      sdk.sdk,
      AbortSignal.timeout(15000),
    );
    const compatible = selectImages(images, Number(min), abi, flavor === play);
    output.appendLine(
      JSON.stringify({ sdk: sdk.sdk, installed: images, compatible }, null, 2),
    );
    output.show();
    if (compatible.length === 0) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t("No installed image matches the selected requirements"),
      );
      return;
    }
    const picked = await vscode.window.showQuickPick(
      compatible.map((image) => ({
        label: image.packageId,
        description: vscode.l10n.t("Android API {0}", image.api),
      })),
      { placeHolder: vscode.l10n.t("Review an installed system image") },
    );
    if (picked)
      output.appendLine(
        vscode.l10n.t("Reviewed image: {0}. No AVD was created.", picked.label),
      );
  });
  command("listAvds", async () => {
    trusted();
    const folder = await selectRoot();
    const sdk = await discoverSdk(folder.uri.fsPath);
    if (!sdk?.emulator) throw new Error("android-emulator-tool-missing");
    const choice = await vscode.window.showWarningMessage(
      vscode.l10n.t("List AVDs using {0}?", sdk.emulator),
      { modal: true },
      vscode.l10n.t("List AVDs"),
    );
    if (choice !== vscode.l10n.t("List AVDs")) return;
    trusted();
    const avds = await listInstalledAvds(
      sdk.emulator,
      AbortSignal.timeout(15000),
    );
    output.appendLine(JSON.stringify({ installedAvds: avds }, null, 2));
    output.show();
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
        { placeHolder: vscode.l10n.t("Choose an installed system image") },
      );
      if (!picked) return;
      const query = vscode.l10n.t("Query device profiles");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
        { placeHolder: vscode.l10n.t("Choose a device profile") },
      );
      if (!device) return;
      const existing = await installed(bounded(15000));
      const name = await vscode.window.showInputBox({
        prompt: vscode.l10n.t("Name for the new AVD"),
        validateInput: async (value) => {
          if (!avdNamePattern.test(value))
            return vscode.l10n.t(
              "Use letters, numbers, dots, dashes and underscores",
            );
          try {
            await assertAvdNameFree(value, existing, avdHome());
          } catch {
            return vscode.l10n.t("An AVD with this name already exists");
          }
          return undefined;
        },
      });
      if (!name) return;
      const create = vscode.l10n.t("Create AVD");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
        vscode.l10n.t(
          "AVD {0} created. Use Boot installed AVD to start it.",
          name,
        ),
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
      const inspect = vscode.l10n.t("Inspect installed AVDs");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t("Query local Android tools at {0}?", sdk.sdk),
          { modal: true },
          inspect,
        )) !== inspect
      )
        return;
      trusted();
      const avd = await vscode.window.showQuickPick(
        await listInstalledAvds(emulator, AbortSignal.timeout(15000)),
        { placeHolder: vscode.l10n.t("Select an installed AVD") },
      );
      if (!avd) return;
      const portText = await vscode.window.showInputBox({
        prompt: vscode.l10n.t("Even emulator console port (5554–5682)"),
        value: "5554",
        validateInput: (value) =>
          /^\d{4}$/.test(value) &&
          Number(value) >= 5554 &&
          Number(value) <= 5682 &&
          Number(value) % 2 === 0
            ? undefined
            : vscode.l10n.t("Choose a valid even console port"),
      });
      if (!portText) return;
      const managed = vscode.l10n.t("Managed emulator");
      const external = vscode.l10n.t("External emulator");
      const mode = await vscode.window.showQuickPick([managed, external], {
        placeHolder: vscode.l10n.t("Choose emulator ownership"),
      });
      if (!mode) return;
      const light = await chooseLight(
        vscode.l10n.t(
          "Emulator profile: light uses 2 GB of memory, no audio and no snapshot saving",
        ),
      );
      if (light === undefined) return;
      if (mode === managed) await checkGradleHost();
      const launch = vscode.l10n.t("Boot AVD");
      const message =
        mode === managed
          ? vscode.l10n.t(
              "Boot {0} on port {1} as a managed emulator? Stop Workspace closes this instance without wiping its data.",
              avd,
              portText,
            )
          : vscode.l10n.t(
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
          title: vscode.l10n.t("Vivativo: booting Android emulator"),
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
              output.show();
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
    const query = vscode.l10n.t("Query devices");
    if (
      (await vscode.window.showWarningMessage(
        vscode.l10n.t("Query local ADB devices using {0}?", sdk.adb),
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
      placeHolder: vscode.l10n.t("Choose an emulator for this workspace"),
    });
    if (!chosen) return;
    selectedDevice = chosen.device;
    deviceRoot = folder.uri.fsPath;
    selectedAdb = await realpath(sdk.adb);
    output.appendLine(
      vscode.l10n.t(
        "Selected emulator: {0} ({1}). Stream not connected.",
        chosen.device.avd,
        chosen.device.serial,
      ),
    );
    output.show();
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
        openLabel: vscode.l10n.t("Select Gradle project"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const project = relative(folder.uri.fsPath, selected[0].fsPath) || ".";
      const task = await chooseAssembleTask(
        selected[0].fsPath,
        vscode.l10n.t("Gradle assemble task"),
        (value) =>
          validAssembleTask(value)
            ? undefined
            : vscode.l10n.t("Enter an explicit assemble task"),
      );
      if (!task) return;
      const plan = await prepareGradleBuild(folder.uri.fsPath, project, task);
      output.appendLine(redact(JSON.stringify(plan, null, 2)));
      output.show();
      await checkGradleHost();
      const approve = vscode.l10n.t("Approve Gradle build");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
            "Run {0} in {1}? Gradle executes project code and may download dependencies. Review the output and wrapper provenance.",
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
          title: vscode.l10n.t("Vivativo: building Android"),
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
            output.appendLine(vscode.l10n.t("Gradle build succeeded"));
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
      const browse = vscode.l10n.t("Browse for Gradle output metadata");
      const choice = await vscode.window.showQuickPick([
        ...candidates.map((candidate) => ({
          label: candidate.applicationId + " / " + candidate.variant,
          description: candidate.metadataPath,
          path: candidate.metadataPath,
        })),
        { label: browse, description: "", path: "" },
      ]);
      if (!choice) return;
      let path = choice.path;
      if (!path) {
        const metadata = await vscode.window.showOpenDialog({
          defaultUri: folder.uri,
          canSelectMany: false,
          filters: { [vscode.l10n.t("Gradle output metadata")]: ["json"] },
        });
        if (!metadata?.[0] || metadata[0].scheme !== "file") return;
        path = relative(folder.uri.fsPath, metadata[0].fsPath);
      }
      const artifact = await resolveApk(folder.uri.fsPath, path);
      const install = vscode.l10n.t("Install and launch");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
          title: vscode.l10n.t("Vivativo: deploying to Android"),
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
            output.show();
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
        { label: vscode.l10n.t("Back"), action: "back" },
        { label: vscode.l10n.t("Home"), action: "home" },
        { label: vscode.l10n.t("Recent apps"), action: "overview" },
      ];
      const choice = await vscode.window.showQuickPick(choices, {
        placeHolder: vscode.l10n.t("Select Android navigation action"),
      });
      if (!choice) return;
      const approve = vscode.l10n.t("Send navigation key");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
            "Send {0} to emulator {1}?",
            choice.label,
            identity.avd,
          ),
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
      output.appendLine(
        vscode.l10n.t("Navigation key sent to {0}", identity.avd),
      );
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
      openLabel: vscode.l10n.t("Select your installed scrcpy program"),
    });
    if (!selected?.[0] || selected[0].scheme !== "file") return;
    const viewer = await resolveViewer(selected[0].fsPath);
    const open = vscode.l10n.t("Open external viewer");
    if (
      (await vscode.window.showWarningMessage(
        vscode.l10n.t(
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
        openLabel: vscode.l10n.t("Select pinned scrcpy 5.0.1 server"),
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
          { label: vscode.l10n.t("Read-only video"), interactive: false },
          { label: vscode.l10n.t("Interactive touch"), interactive: true },
        ],
        { placeHolder: vscode.l10n.t("Choose Android Live View mode") },
      );
      if (!mode) return;
      const duration = await vscode.window.showQuickPick(
        LIVE_VIEW_DURATIONS.map((seconds) => ({
          label: vscode.l10n.t("{0} minutes", seconds / 60),
          seconds,
        })),
        { placeHolder: vscode.l10n.t("Choose Live View duration") },
      );
      if (!duration) return;
      const light = await chooseLight(
        vscode.l10n.t("Video quality: light is 800 px, 20 fps and 2 Mbit/s"),
      );
      if (light === undefined) return;
      const approve = mode.interactive
        ? vscode.l10n.t("Start interactive Live View")
        : vscode.l10n.t("Start read-only Live View");
      if (
        (await vscode.window.showWarningMessage(
          mode.interactive
            ? vscode.l10n.t(
                "Mirror and control {0} for up to {1} minutes? Touch, navigation and typed ASCII characters act on this emulator. No recording or clipboard is enabled.",
                identity.avd,
                duration.seconds / 60,
              )
            : vscode.l10n.t(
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
      const again = vscode.l10n.t("Retry Live View");
      const capture = vscode.l10n.t("Capture read-only snapshot");
      output.appendLine(redact(String(error)));
      const viewer = vscode.l10n.t("Open external viewer");
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t("Live View ended. Choose a new session or snapshot."),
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
    const save = vscode.l10n.t("Save screenshot");
    if (
      (await vscode.window.showWarningMessage(
        vscode.l10n.t(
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
        ? vscode.l10n.t("Screenshot saved on the emulator: {0}", saved.path)
        : vscode.l10n.t(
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
      const approve = vscode.l10n.t("Capture read-only snapshot");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
        vscode.l10n.t("Android snapshot"),
        vscode.ViewColumn.Beside,
        { enableScripts: false, localResourceRoots: [] },
      );
      snapshotPanel = panel;
      panel.onDidDispose(() => {
        if (snapshotPanel === panel) snapshotPanel = undefined;
      });
      panel.webview.html = snapshotHtml(
        bytes,
        vscode.l10n.t("Android snapshot"),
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
      prompt: vscode.l10n.t("Running Android application ID"),
      placeHolder: "com.example.app",
      validateInput: (value) =>
        validApplicationId(value)
          ? undefined
          : vscode.l10n.t("Enter a valid Android application ID"),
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
      vscode.l10n.t("Capture app logs"),
      (applicationId, avd) =>
        vscode.l10n.t(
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
        title: vscode.l10n.t("Vivativo: reading application logs"),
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
      vscode.l10n.t(
        "Application log snapshot: {0} ({1})",
        applicationId,
        identity.avd,
      ),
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
      vscode.l10n.t("Follow app logs"),
      (applicationId, avd) =>
        vscode.l10n.t(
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
            ? vscode.l10n.t(
                "The application process ended. Use Deploy APK or capture the logs to look for a crash.",
              )
            : reason === "disconnected"
              ? vscode.l10n.t("The log connection closed.")
              : vscode.l10n.t("Live log stopped."),
        );
      })
      .catch((error: unknown) => {
        const problem = describeError(error);
        channel.appendLine(
          `${vscode.l10n.t(problem.message)} ${vscode.l10n.t(problem.action)} (${problem.code})`,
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
    const url = await vscode.window.showQuickPick(urls);
    if (!url) return;
    const inside = vscode.l10n.t("Preview inside VS Code");
    const browser = vscode.l10n.t("Open in browser");
    const target = await vscode.window.showQuickPick([inside, browser]);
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
        "refuses-framing": vscode.l10n.t(
          "The page does not allow being embedded.",
        ),
        unreachable: vscode.l10n.t("The page did not respond."),
        "leaves-origin": vscode.l10n.t(
          "The page redirects to a different address.",
        ),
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
      vscode.l10n.t("Web preview: {0}", new URL(url).host),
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
        reload: vscode.l10n.t("Reload"),
        browser,
        hint: vscode.l10n.t(
          "If the page stays blank, open it in the browser. Sign-in and some browser features may not work inside the preview.",
        ),
        frame: vscode.l10n.t("Application preview"),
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
        output.appendLine(vscode.l10n.t("Reload paused: review changes"));
        return;
      }
      for (const [id, spec] of specs) {
        const path = relative(join(base, spec.cwd), uri.fsPath);
        const impact = serviceImpact(spec, path);
        if (impact === "review") {
          clearWatch();
          output.appendLine(vscode.l10n.t("Reload paused: review changes"));
          return;
        }
        if (impact === "restart") {
          if (control.accept(id, path)) queue.push(id, path);
          else panel.refresh();
        }
        if (impact === "hmr")
          output.appendLine(vscode.l10n.t("Native HMR delegated: {0}", id));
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
      { placeHolder: vscode.l10n.t("Pause or resume reload for a service") },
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
        openLabel: vscode.l10n.t("Select Gradle project"),
      });
      if (!selected?.[0] || selected[0].scheme !== "file") return;
      const project = relative(base, selected[0].fsPath) || ".";
      const task = await chooseAssembleTask(
        selected[0].fsPath,
        vscode.l10n.t("Android Smart Reload debug assemble task"),
        (value) => {
          try {
            reloadVariant(value);
            return undefined;
          } catch {
            return vscode.l10n.t(
              "Enter an explicit module debug assemble task",
            );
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
        { placeHolder: vscode.l10n.t("Select existing debug APK metadata") },
      );
      if (!chosen) return;
      const suggested = await suggestReloadModules(
        base,
        project,
        reloadVariant(task).module,
      );
      const extra = await vscode.window.showInputBox({
        prompt: suggested.length
          ? vscode.l10n.t(
              "Additional Android modules detected from Gradle files; review them",
            )
          : vscode.l10n.t(
              "Additional Android modules (comma-separated, optional)",
            ),
        value: suggested.join(","),
        placeHolder: "core/ui,feature/login",
        validateInput: (value) => {
          try {
            parseReloadModules(value);
          } catch {
            return vscode.l10n.t("Enter valid relative module paths");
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
      output.appendLine(redact(JSON.stringify(plan, null, 2)));
      output.show();
      await checkGradleHost();
      const enable = vscode.l10n.t("Enable Android Smart Reload");
      if (
        (await vscode.window.showWarningMessage(
          vscode.l10n.t(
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
          androidState = vscode.l10n.t("Building Android");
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
            androidState = vscode.l10n.t(
              "Build failed: the emulator still runs the previous version",
            );
            output.appendLine(androidState);
            panel.refresh();
            void vscode.window.showWarningMessage(androidState);
            return;
          }
          androidState = vscode.l10n.t("Android application updated");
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
            androidState = vscode.l10n.t("Reload failed; review Android state");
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
          output.appendLine(vscode.l10n.t("Reload paused: review changes"));
          void stopAndroidReload();
        }
      };
      androidWatcher.onDidChange(accept);
      androidWatcher.onDidCreate(accept);
      androidWatcher.onDidDelete(accept);
      androidState = vscode.l10n.t("Watching Android source");
    } finally {
      androidBusy = false;
    }
  });
  if (launcher.visible) openFromSidebar();
}
export async function deactivate() {
  await cleanup();
}
