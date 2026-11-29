import { execFile } from "node:child_process";
import { redact } from "./redact";
import { resolveWindowsExecutable } from "./windows-command";

export interface ComposeTarget {
  cwd: string;
  /** Absolute, already confined to the workspace. */
  file: string;
  service: string;
  timeoutMs: number;
}

export interface ComposeResource {
  /** True when this start left at least one container running that was not. */
  owned: boolean;
  /** The command that follows this service's log from now on. */
  logsCommand: string[];
  /** Stops only the services this start brought up; keeps containers and data. */
  stop(): Promise<void>;
}

/** Runs the docker CLI without a shell and resolves with its output. */
export type DockerRunner = (
  args: string[],
  cwd: string,
  timeoutMs: number,
  signal?: AbortSignal,
) => Promise<{ stdout: string; stderr: string }>;

const queryMs = 30000;
const localHost = /^(?:unix|npipe):\/\//;
const serviceName = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;

export const runDocker: DockerRunner = async (args, cwd, timeoutMs, signal) => {
  const file =
    process.platform === "win32"
      ? (await resolveWindowsExecutable("docker")).path
      : "docker";
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        cwd,
        signal,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        if (!error) return resolve({ stdout, stderr });
        reject(Object.assign(new Error("docker-command-failed"), { stderr }));
      },
    );
  });
};

/** Refuses TCP and SSH engines so a workspace cannot act on another host. */
export async function assertLocalEngine(
  cwd: string,
  signal: AbortSignal,
  run: DockerRunner = runDocker,
  environment: NodeJS.ProcessEnv = process.env,
): Promise<void> {
  const override = environment.DOCKER_HOST;
  const host =
    override ||
    (
      await run(
        ["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
        cwd,
        queryMs,
        signal,
      )
    ).stdout.trim();
  if (!localHost.test(host)) throw new Error("compose-remote-engine-denied");
}

export async function startCompose(
  target: ComposeTarget,
  signal: AbortSignal,
  log: (line: string) => void,
  run: DockerRunner = runDocker,
): Promise<ComposeResource> {
  if (!serviceName.test(target.service))
    throw new Error("compose-service-invalid");
  signal.throwIfAborted();
  await assertLocalEngine(target.cwd, signal, run);
  const since = new Date().toISOString();
  // Compose chooses its usual project name, so existing volumes are reused.
  const compose = (args: string[], timeoutMs: number, cancel?: AbortSignal) =>
    run(
      ["compose", "--file", target.file, ...args],
      target.cwd,
      timeoutMs,
      cancel,
    );
  const running = async (cancel?: AbortSignal) =>
    new Set(
      (
        await compose(
          ["ps", "--services", "--status", "running"],
          queryMs,
          cancel,
        )
      ).stdout
        .split(/\r?\n/)
        .filter((name) => serviceName.test(name)),
    );
  const before = await running(signal);
  let started: string[] = [];
  let stopped = false;
  const stop = async () => {
    if (stopped || !started.length) return;
    // Not cancellable: shutdown must finish after the session is aborted.
    await compose(["stop", ...started], target.timeoutMs);
    stopped = true;
  };
  const track = async () => {
    started = [...(await running())].filter((name) => !before.has(name));
  };
  try {
    await compose(
      [
        "up",
        "--detach",
        "--wait",
        "--wait-timeout",
        String(Math.ceil(target.timeoutMs / 1000)),
        "--no-build",
        "--no-recreate",
        "--pull",
        "never",
        target.service,
      ],
      target.timeoutMs + queryMs,
      signal,
    );
    await track();
    signal.throwIfAborted();
  } catch (error) {
    const stderr = (error as { stderr?: string }).stderr;
    if (stderr) log(redact(stderr.slice(-8192)));
    // Read before stopping, so the state describes the failure.
    const detail = await compose(
      ["ps", "--all", "--format", "json", target.service],
      queryMs,
    ).then(
      (result) => composeStatus(result.stdout),
      () => undefined,
    );
    if (detail) log(`\n${detail}\n`);
    await track();
    await stop();
    signal.throwIfAborted();
    throw new Error(
      stderr && /No such image/i.test(stderr)
        ? "compose-image-missing"
        : "compose-up-failed",
    );
  }
  return {
    owned: started.length > 0,
    logsCommand: [
      "compose",
      "--file",
      target.file,
      "logs",
      "--follow",
      "--no-color",
      "--no-log-prefix",
      "--since",
      since,
      target.service,
    ],
    stop,
  };
}

/** One line per container from `compose ps --format json`. */
export function composeStatus(output: string): string | undefined {
  const lines = output.split(/\r?\n/).flatMap((line) => {
    try {
      const item = JSON.parse(line) as Record<string, unknown>;
      const text = (value: unknown) =>
        typeof value === "string" ? value.slice(0, 64) : "";
      return [
        [
          `${text(item.Service)}: state ${text(item.State) || "unknown"}`,
          text(item.Health) && `health ${text(item.Health)}`,
          typeof item.ExitCode === "number" && item.ExitCode
            ? `exit code ${item.ExitCode}`
            : "",
        ]
          .filter(Boolean)
          .join(", "),
      ];
    } catch {
      return [];
    }
  });
  return lines.length ? lines.slice(0, 8).join("\n") : undefined;
}

/**
 * Downloads the image of one declared service. Only called after the developer
 * approved the exact image names.
 */
export async function composeImages(
  target: Pick<ComposeTarget, "cwd" | "file" | "service">,
  signal: AbortSignal,
  run: DockerRunner = runDocker,
): Promise<{ images: string[]; pull: () => Promise<void> }> {
  if (!serviceName.test(target.service))
    throw new Error("compose-service-invalid");
  await assertLocalEngine(target.cwd, signal, run);
  const base = ["compose", "--file", target.file];
  const images = (
    await run(
      [...base, "config", "--images", target.service],
      target.cwd,
      queryMs,
      signal,
    )
  ).stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(0, 16);
  return {
    images,
    pull: async () => {
      await assertLocalEngine(target.cwd, signal, run);
      await run(
        [...base, "pull", "--quiet", target.service],
        target.cwd,
        30 * 60 * 1000,
        signal,
      );
    },
  };
}
