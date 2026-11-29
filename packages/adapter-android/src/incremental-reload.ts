import { isAbsolute, relative, resolve, sep } from "node:path";
import { changeKind, normalizeReloadPath } from "../../core/src/reload";
import { prepareGradleBuild, runGradleBuild } from "./gradle";
import { resolveApk } from "./metadata";
import { deployApk } from "./deploy";
import { verifyDevice, type DeviceIdentity } from "./adb";
import type { WindowsHelper } from "../../runtime/src/windows-helper";
import { reviewReloadModules } from "./reload-modules";

export function reloadVariant(task: string): {
  module: string;
  variant: string;
} {
  const match =
    /^:((?:[A-Za-z0-9_-]+:)*[A-Za-z0-9_-]+):assemble([A-Z][A-Za-z0-9]*Debug|Debug)$/.exec(
      task,
    );
  if (!match || task.length > 160)
    throw new Error("reload-debug-task-required");
  const name = match[2]!;
  return {
    module: match[1]!.replaceAll(":", "/"),
    variant: name[0]!.toLowerCase() + name.slice(1),
  };
}

/** A failed build installs nothing, so watching can safely continue. */
export function keepsPreviousApplication(error: unknown): boolean {
  return error instanceof Error && error.message === "gradle-build-failed";
}

export function androidImpact(
  path: string,
  module: string,
  dependencies: string[] = [],
): "ignore" | "review" | "source" {
  const kind = changeKind(path);
  if (kind !== "source") return kind;
  const normalized = normalizeReloadPath(path);
  if (
    !normalized ||
    ![module, ...dependencies].some((item) =>
      normalized.startsWith(item + "/src/"),
    )
  )
    return "ignore";
  return /\.(?:kt|java|xml|aidl|proto|json|properties|png|jpe?g|webp|svg|ttf|otf|html|css|js|ts)$/i.test(
    normalized,
  )
    ? "source"
    : "ignore";
}

export async function prepareAndroidReload(
  root: string,
  project: string,
  task: string,
  metadataPath: string,
  dependencies: string[] = [],
) {
  const selected = reloadVariant(task);
  const gradle = await prepareGradleBuild(root, project, task);
  const artifact = await resolveApk(root, metadataPath);
  const moduleRoot = resolve(gradle.cwd, selected.module);
  const apkRoot = resolve(moduleRoot, "build", "outputs", "apk");
  const rel = relative(apkRoot, artifact.apk);
  const metadata = resolve(root, metadataPath);
  if (
    !rel ||
    isAbsolute(rel) ||
    rel === ".." ||
    rel.startsWith(".." + sep) ||
    resolve(artifact.apk, "..") !== resolve(metadata, "..") ||
    artifact.variant !== selected.variant
  )
    throw new Error("reload-artifact-variant-mismatch");
  const sourceModule = normalizeReloadPath(relative(root, moduleRoot));
  if (!sourceModule) throw new Error("reload-module-path-invalid");
  const reviewedModules = await reviewReloadModules(
    root,
    project,
    selected.module,
    dependencies,
  );
  return {
    project,
    task,
    metadataPath,
    gradle,
    artifact,
    sourceModule,
    reviewedModules,
  };
}

export type AndroidReloadPlan = Awaited<
  ReturnType<typeof prepareAndroidReload>
>;

export interface ReloadOps {
  prepare: typeof prepareAndroidReload;
  build: typeof runGradleBuild;
  deploy: typeof deployApk;
  verify: typeof verifyDevice;
}

export async function runAndroidReload(
  root: string,
  adb: string,
  identity: DeviceIdentity,
  plan: AndroidReloadPlan,
  signal: AbortSignal,
  approved: () => Promise<void>,
  log: (line: string) => void,
  ops: ReloadOps = {
    prepare: prepareAndroidReload,
    build: runGradleBuild,
    deploy: deployApk,
    verify: verifyDevice,
  },
  windowsHelper?: WindowsHelper,
) {
  const check = async () => {
    signal.throwIfAborted();
    await approved();
    const current = await ops.prepare(
      root,
      plan.project,
      plan.task,
      plan.metadataPath,
      plan.reviewedModules?.modules,
    );
    if (
      current.gradle.digest !== plan.gradle.digest ||
      JSON.stringify(current.reviewedModules) !==
        JSON.stringify(plan.reviewedModules) ||
      JSON.stringify(current.artifact) !== JSON.stringify(plan.artifact)
    )
      throw new Error("reload-plan-changed");
    signal.throwIfAborted();
  };
  await check();
  await ops.verify(adb, identity, signal);
  await check();
  await ops.build(
    root,
    plan.project,
    plan.task,
    plan.gradle.digest,
    signal,
    log,
    process.env,
    windowsHelper,
  );
  await check();
  await ops.verify(adb, identity, signal);
  await check();
  return ops.deploy(root, adb, identity, plan.metadataPath, signal, check, log);
}
