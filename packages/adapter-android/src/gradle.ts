import { createHash } from "node:crypto";
import { realpath } from "node:fs/promises";
import { join, relative } from "node:path";
import { discoverJdk } from "./discovery";
import { directory } from "../../runtime/src/paths";
import { readBoundedFile } from "../../runtime/src/bounded-file";
import { startProcess } from "../../runtime/src/process";
import { startWindowsJob } from "../../runtime/src/windows-job";
import {
  verifyWindowsHelper,
  type WindowsHelper,
} from "../../runtime/src/windows-helper";

export function validAssembleTask(task: string): boolean {
  return (
    task.length <= 160 &&
    /^:(?:[A-Za-z0-9_-]+:)*assemble[A-Z][A-Za-z0-9]*$/.test(task)
  );
}

export async function prepareGradleBuild(
  root: string,
  project: string,
  task: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  if (!validAssembleTask(task)) throw new Error("gradle-task-not-allowed");
  const base = await realpath(root);
  const cwd = await directory(base, project);
  const jdk = await discoverJdk(cwd, env);
  if (!jdk) throw new Error("gradle-jdk-not-found");
  const jar = "gradle/wrapper/gradle-wrapper.jar";
  const properties = "gradle/wrapper/gradle-wrapper.properties";
  const hash = createHash("sha256");
  const add = (value: string) =>
    hash.update(JSON.stringify(value)).update("\n");
  add(base);
  add(cwd);
  add(jdk.java);
  add(task);
  const fingerprint = async (name: string, required = false) => {
    add(name);
    try {
      const bytes = await readBoundedFile(cwd, name, 4 * 1024 * 1024);
      const digest = createHash("sha256").update(bytes).digest("hex");
      add(digest);
      return digest;
    } catch (error) {
      if (required || (error as NodeJS.ErrnoException).code !== "ENOENT")
        throw error;
      add("absent");
      return undefined;
    }
  };
  const wrapperHash = await fingerprint(jar, true);
  await fingerprint(properties, true);
  const settings = await fingerprint("settings.gradle");
  const kotlinSettings = await fingerprint("settings.gradle.kts");
  if (!settings && !kotlinSettings)
    throw new Error("gradle-settings-not-found");
  const module = task.split(":").slice(1, -1).join("/");
  for (const name of [
    "build.gradle",
    "build.gradle.kts",
    "gradle.properties",
    "gradle/libs.versions.toml",
    "gradle/verification-metadata.xml",
    "gradle.lockfile",
    ...(module
      ? [
          join(module, "build.gradle"),
          join(module, "build.gradle.kts"),
          join(module, "gradle.properties"),
          join(module, "gradle.lockfile"),
        ]
      : []),
  ]) {
    await fingerprint(name);
  }
  return {
    cwd,
    project: relative(base, cwd) || ".",
    file: jdk.java,
    args: [
      "-Dorg.gradle.appname=gradlew",
      "-classpath",
      join(cwd, jar),
      "org.gradle.wrapper.GradleWrapperMain",
      "--no-daemon",
      "--console=plain",
      task,
    ],
    wrapperHash,
    digest: hash.digest("hex"),
  };
}

export async function runGradleBuild(
  root: string,
  project: string,
  task: string,
  digest: string,
  signal: AbortSignal,
  log: (line: string) => void,
  env: NodeJS.ProcessEnv = process.env,
  windowsHelper?: WindowsHelper,
) {
  if (process.platform === "win32" && !windowsHelper)
    throw new Error("gradle-windows-process-ownership-pending");
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(600000)]);
  bounded.throwIfAborted();
  const plan = await prepareGradleBuild(root, project, task, env);
  if (plan.digest !== digest) throw new Error("gradle-plan-changed");
  bounded.throwIfAborted();
  const owned =
    process.platform === "win32" && windowsHelper
      ? await startWindowsJob(
          await verifyWindowsHelper(windowsHelper),
          plan.file,
          plan.args,
          plan.cwd,
          bounded,
          log,
        )
      : await startProcess(plan.file, plan.args, plan.cwd, bounded, log);
  let abort: (() => void) | undefined;
  try {
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(bounded.reason);
      bounded.addEventListener("abort", abort, { once: true });
      if (bounded.aborted) abort();
    });
    const code = await Promise.race([owned.exit, cancelled]);
    bounded.throwIfAborted();
    if (code !== 0) throw new Error("gradle-build-failed");
  } finally {
    if (abort) bounded.removeEventListener("abort", abort);
    if (bounded.aborted) await owned.stop();
  }
}
