import {
  serviceCommand,
  type Manifest,
  type ServiceSpec,
} from "../../contracts/src/manifest";
import type { ServicePhase } from "../../contracts/src/events";
import { dependencyOrder } from "./dag";
import { databaseTargets } from "./migration";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { schedule, serialQueue } from "./scheduler";
import { RestartBudget } from "./restart-budget";
import { setTimeout as delay } from "node:timers/promises";
import { startProcess, type OwnedProcess } from "../../runtime/src/process";
import { confined, directory } from "../../runtime/src/paths";
import { startCompose, type ComposeResource } from "../../runtime/src/compose";
import { waitHealthy } from "../../runtime/src/health";
import { assertPortsAvailable } from "../../runtime/src/ports";
import { ServiceLogs, type LogEntry } from "./service-logs";
import type { DatabaseCheck } from "../../runtime/src/database-readiness";
import { startWindowsJob } from "../../runtime/src/windows-job";
import {
  verifyWindowsHelper,
  type WindowsHelper,
} from "../../runtime/src/windows-helper";
import {
  launchArguments,
  resolveWindowsExecutable,
  type WindowsExecutable,
} from "../../runtime/src/windows-command";

const startConcurrency = 4;
export interface WindowsSessionRuntime {
  helper: WindowsHelper;
  executables: ReadonlyMap<string, WindowsExecutable>;
}
export interface MigrationRequest {
  service: string;
  command: string[];
  cwd: string;
  databases: string[];
}
export interface SessionOptions {
  /** Rechecked before every effect; throws when the plan changed. */
  assertApproved?: () => Promise<void>;
  windowsRuntime?: WindowsSessionRuntime;
  checkDatabase?: DatabaseCheck;
  /** Without it, migration jobs never run. */
  confirmMigration?: (request: MigrationRequest) => Promise<boolean>;
}
type Entry = {
  phase: ServicePhase;
  ownership: "managed" | "external";
  process?: OwnedProcess;
  compose?: ComposeResource;
  /** Follows the log of a Compose service. */
  composeLogs?: OwnedProcess;
  /** Binary built by this session for a go service. */
  binary?: string;
  error?: string;
};
export class Session {
  readonly states = new Map<string, Entry>();
  readonly logs: ServiceLogs;
  private readonly aborter = new AbortController();
  private busy = false;
  private stopping = false;
  private pendingStop?: Promise<void>;
  private activeOperation?: Promise<void>;
  private readonly budgets = new Map<string, RestartBudget>();
  private buildFolder?: Promise<string>;
  private builds = 0;
  // Compose ownership compares running services, so its starts cannot overlap.
  private readonly composeQueue = serialQueue();
  private readonly promptQueue = serialQueue();
  private readonly order: string[];
  constructor(
    private root: string,
    private manifest: Manifest,
    private profile: string,
    private change: () => void,
    output: (id: string, line: string, entry: LogEntry) => void,
    private readonly options: SessionOptions = {},
  ) {
    this.logs = new ServiceLogs((entry) =>
      output(entry.service, entry.line, entry),
    );
    this.order = dependencyOrder(manifest, profile);
    for (const id of this.order) {
      this.states.set(id, { phase: "idle", ownership: "external" });
      const restart = manifest.services[id]!.restart;
      if (restart) this.budgets.set(id, new RestartBudget(restart));
    }
  }
  private update(id: string, phase: ServicePhase, error?: string) {
    const e = this.states.get(id)!;
    e.phase = phase;
    e.error = error;
    this.change();
  }
  /** Raw process output. */
  private record(id: string, chunk: string) {
    this.logs.write(id, chunk);
  }
  /** Stops whatever this session started for a service. */
  private async release(entry: Entry) {
    await entry.composeLogs?.stop();
    entry.composeLogs = undefined;
    await entry.process?.stop();
    entry.process = undefined;
    await entry.compose?.stop();
    entry.compose = undefined;
  }
  /** Starts a process this session owns, without a shell. */
  private async spawnOwned(
    file: string,
    args: string[],
    cwd: string,
    log: (line: string) => void,
    reviewed: WindowsExecutable | undefined,
  ): Promise<OwnedProcess> {
    const signal = this.aborter.signal;
    if (process.platform !== "win32")
      return startProcess(file, args, cwd, signal, log);
    const runtime = this.options.windowsRuntime;
    if (!runtime || !reviewed)
      throw new Error("windows-job-helper-unavailable");
    const helper = await verifyWindowsHelper(runtime.helper);
    const target = await resolveWindowsExecutable(file);
    if (JSON.stringify(target) !== JSON.stringify(reviewed))
      throw new Error("windows-executable-changed");
    signal.throwIfAborted();
    return startWindowsJob(
      helper,
      target.path,
      launchArguments(target, args),
      cwd,
      signal,
      log,
    );
  }
  /** Container output joins the unified log; failing to follow is not fatal. */
  private async followComposeLogs(id: string, entry: Entry, cwd: string) {
    try {
      const args = entry.compose!.logsCommand;
      const log = (chunk: string) => this.record(id, chunk);
      entry.composeLogs =
        process.platform === "win32"
          ? await this.spawnOwned(
              "docker",
              args,
              cwd,
              log,
              await resolveWindowsExecutable("docker"),
            )
          : await this.spawnOwned("docker", args, cwd, log, undefined);
    } catch {
      this.logs.note(id, "compose-logs-unavailable");
    }
  }
  /** Exit status, or null when the process outlives the limit. */
  private exitWithin(owned: OwnedProcess, timeoutMs: number) {
    return Promise.race([
      owned.exit,
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), timeoutMs).unref();
      }),
    ]);
  }
  /** Compiles to a new file so a running previous binary is never touched. */
  private async build(id: string, spec: ServiceSpec, cwd: string) {
    this.buildFolder ??= mkdtemp(join(tmpdir(), "vivativo-build-"));
    const suffix = process.platform === "win32" ? ".exe" : "";
    const output = join(
      await this.buildFolder,
      `${id}-${++this.builds}${suffix}`,
    );
    await this.options.assertApproved?.();
    const compiler = await this.spawnOwned(
      "go",
      ["build", "-o", output, spec.go!.package],
      cwd,
      (line) => this.record(id, line),
      this.options.windowsRuntime?.executables.get(id),
    );
    const code = await this.exitWithin(compiler, spec.timeoutMs);
    await compiler.stop();
    this.aborter.signal.throwIfAborted();
    if (code !== 0) throw new Error("build-failed");
    return output;
  }
  private async requireMigrationApproval(id: string, spec: ServiceSpec) {
    const command = serviceCommand(spec)!;
    // One prompt at a time when migrations are scheduled in parallel.
    const approved = await this.promptQueue(
      async () =>
        !this.aborter.signal.aborted &&
        !!(await this.options.confirmMigration?.({
          service: id,
          command: [command.file, ...command.args],
          cwd: spec.cwd,
          databases: databaseTargets(this.manifest, id),
        })),
    );
    this.aborter.signal.throwIfAborted();
    if (!approved) throw new Error("migration-not-approved");
    // The plan may have changed while the dialog was open.
    await this.options.assertApproved?.();
  }
  private async launch(id: string, spec: ServiceSpec, prebuilt?: string) {
    const entry = this.states.get(id)!;
    const signal = this.aborter.signal;
    await this.options.assertApproved?.();
    signal.throwIfAborted();
    this.logs.startAttempt(id);
    this.update(id, "starting");
    if (spec.migration) await this.requireMigrationApproval(id, spec);
    if (spec.adapter === "android-native")
      throw new Error("adapter-not-implemented");
    if (spec.compose) {
      const cwd = await directory(this.root, spec.cwd);
      const file = await confined(cwd, spec.compose.file);
      await this.options.assertApproved?.();
      signal.throwIfAborted();
      const target = {
        cwd,
        file,
        service: spec.compose.service,
        timeoutMs: spec.timeoutMs,
      };
      entry.compose = await this.composeQueue(() =>
        startCompose(target, signal, (line) => this.record(id, line)),
      );
      if (entry.compose.owned) entry.ownership = "managed";
      await this.followComposeLogs(id, entry, cwd);
    } else if (spec.mode === "managed") {
      if (!spec.exec && !spec.go) throw new Error("missing-command");
      // An occupied port is a conflict even when HTTP readiness fails.
      if (spec.kind !== "job" && spec.health)
        await assertPortsAvailable(spec.health, signal);
      const cwd = await directory(this.root, spec.cwd);
      await this.options.assertApproved?.();
      signal.throwIfAborted();
      const log = (line: string) => this.record(id, line);
      if (spec.go) {
        const binary = prebuilt ?? (await this.build(id, spec, cwd));
        entry.binary = binary;
        entry.process = await this.spawnOwned(
          binary,
          spec.go.args,
          cwd,
          log,
          process.platform === "win32"
            ? await resolveWindowsExecutable(binary)
            : undefined,
        );
      } else {
        entry.process = await this.spawnOwned(
          spec.exec!.file,
          spec.exec!.args,
          cwd,
          log,
          this.options.windowsRuntime?.executables.get(id),
        );
      }
      entry.ownership = "managed";
      const owned = entry.process;
      void owned.exit.then((code) => {
        this.logs.flush(id);
        if (
          entry.process === owned &&
          !this.stopping &&
          (entry.phase === "ready" || entry.phase === "degraded") &&
          spec.kind !== "job"
        )
          void this.recover(id, spec, entry, owned, "process-exit: " + code);
      });
    }
    if (spec.kind === "job") {
      if (!entry.process) throw new Error("job-requires-process");
      const code = await this.exitWithin(entry.process, spec.timeoutMs);
      if (code !== 0) {
        await entry.process.stop();
        throw new Error("job-failed");
      }
    } else if (spec.health || spec.url) {
      this.update(id, "waiting-ready");
      const health = spec.health ?? {
        type: "http" as const,
        url: spec.url!,
        status: 200,
      };
      const check = waitHealthy(
        health,
        spec.timeoutMs,
        signal,
        await directory(this.root, spec.cwd),
      );
      await (entry.process
        ? Promise.race([
            check,
            entry.process.exit.then(() => {
              throw new Error("process-exit");
            }),
          ])
        : check);
    } else if (spec.mode === "attach") throw new Error("attach-requires-probe");
    signal.throwIfAborted();
    if (spec.adapter === "database") {
      // Approval is rechecked before a stored credential leaves the vault.
      await this.options.assertApproved?.();
      const verdict = await this.options.checkDatabase?.(id, spec, signal);
      signal.throwIfAborted();
      if (verdict?.verified) {
        this.update(id, "ready");
      } else {
        const reason = verdict?.reason ?? "tcp-connected-not-authenticated";
        this.logs.note(id, reason);
        this.update(id, "degraded", reason);
      }
    } else {
      this.budgets.get(id)?.ready();
      this.update(id, "ready");
    }
  }
  /** Retries a crashed service within its budget; Stop cancels the wait. */
  private async recover(
    id: string,
    spec: ServiceSpec,
    entry: Entry,
    crashed: OwnedProcess,
    reason: string,
  ) {
    const budget = this.budgets.get(id);
    if (!budget) return this.update(id, "failed", reason);
    const signal = this.aborter.signal;
    for (;;) {
      const wait = budget.next();
      if (wait === undefined)
        return this.update(id, "failed", "restart-limit-reached");
      this.logs.note(id, `${reason}; restarting in ${wait} ms`);
      this.update(id, "reloading", reason);
      try {
        await delay(wait, undefined, { signal });
        while (this.busy) await this.activeOperation?.catch(() => undefined);
      } catch {
        return;
      }
      // A manual restart or Stop may have replaced the crashed process.
      if (this.stopping || (entry.process && entry.process !== crashed)) return;
      const operation = this.runRestart(id, spec, entry);
      this.activeOperation = operation;
      try {
        await operation;
        return;
      } catch (error) {
        if (this.stopping) return;
        reason = error instanceof Error ? error.message : "unknown-error";
        if (reason.startsWith("Plan changed"))
          return this.update(id, "failed", reason);
      }
    }
  }
  async start() {
    if (this.busy || this.stopping) throw new Error("operation-in-progress");
    const operation = this.runStart();
    this.activeOperation = operation;
    await operation;
  }
  private async runStart() {
    this.busy = true;
    try {
      await schedule(
        this.order,
        (id) => this.manifest.services[id]!.dependsOn.map((d) => d.service),
        startConcurrency,
        (id) => this.startOne(id),
      );
    } finally {
      this.busy = false;
    }
  }
  private async startOne(id: string) {
    if (this.aborter.signal.aborted) return;
    const spec = this.manifest.services[id]!;
    if (
      spec.dependsOn.some((d) => this.states.get(d.service)?.phase !== "ready")
    ) {
      this.update(id, "failed", "dependency-failed");
      return;
    }
    try {
      await this.launch(id, spec);
    } catch (e) {
      await this.release(this.states.get(id)!);
      this.update(
        id,
        "failed",
        e instanceof Error ? e.message : "unknown-error",
      );
    }
  }
  async restart(id: string) {
    if (this.busy || this.stopping) throw new Error("operation-in-progress");
    const spec = this.manifest.services[id],
      entry = this.states.get(id);
    if (
      !spec ||
      !entry ||
      spec.kind !== "service" ||
      entry.ownership !== "managed"
    )
      throw new Error("restart-not-allowed");
    this.budgets.get(id)?.reset();
    const operation = this.runRestart(id, spec, entry);
    this.activeOperation = operation;
    await operation;
  }
  private async runRestart(id: string, spec: ServiceSpec, entry: Entry) {
    this.busy = true;
    try {
      await this.options.assertApproved?.();
    } catch (error) {
      this.busy = false;
      throw error;
    }
    try {
      let prebuilt: string | undefined;
      if (spec.go) {
        this.update(id, "reloading");
        try {
          prebuilt = await this.build(
            id,
            spec,
            await directory(this.root, spec.cwd),
          );
        } catch (error) {
          const previous = entry.process;
          if (
            !previous ||
            !(error instanceof Error) ||
            error.message !== "build-failed" ||
            previous.child.exitCode !== null
          )
            throw error;
          // Keep serving the last good binary; watching can continue.
          this.update(id, "degraded", "build-failed-previous-version-running");
          return;
        }
      }
      this.update(id, "stopping");
      await this.release(entry);
      await this.launch(id, spec, prebuilt);
    } catch (e) {
      await this.release(entry);
      this.update(
        id,
        "failed",
        e instanceof Error ? e.message : "unknown-error",
      );
      throw e;
    } finally {
      this.busy = false;
    }
  }
  stop(): Promise<void> {
    return (this.pendingStop ??= this.runStop());
  }
  private async runStop() {
    this.stopping = true;
    this.aborter.abort();
    await this.activeOperation?.catch(() => undefined);
    for (const id of [...this.order].reverse()) {
      const entry = this.states.get(id)!;
      this.update(id, "stopping");
      try {
        if (entry.ownership === "managed") await this.release(entry);
        this.update(id, "stopped");
      } catch (error) {
        // Report it and keep stopping the remaining services.
        this.logs.note(id, "stop-failed");
        this.update(
          id,
          "failed",
          error instanceof Error ? error.message : "stop-failed",
        );
      }
    }
    const folder = await this.buildFolder?.catch(() => undefined);
    // Best effort: temporary binaries are not user data.
    if (folder)
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  }
  /** Whether Smart Reload watches this service. */
  manifestHasWatch(id: string): boolean {
    return !!this.manifest.services[id]?.watch;
  }
  get profileId() {
    return this.profile;
  }
}
