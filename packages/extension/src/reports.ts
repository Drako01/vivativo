/**
 * Turns what Vivativo found, or is about to run, into words. Values that come
 * from the project are redacted; nothing that will run is left out.
 */
import type { Detection } from "../../contracts/src/adapter";
import {
  healthCommands,
  serviceCommand,
  type CommandSpec,
  type ServiceSpec,
} from "../../contracts/src/manifest";
import { describeError } from "../../contracts/src/errors";
import type { CheckId, DoctorCheck } from "../../adapter-android/src/doctor";
import type { SystemImage } from "../../adapter-android/src/images";
import {
  launchArguments,
  type WindowsExecutable,
} from "../../runtime/src/windows-command";
import { redact } from "../../runtime/src/redact";
import type { MessageArgument } from "./messages";
import type { Report, ReportItem } from "./report-html";

export type Translate = (message: string, ...args: MessageArgument[]) => string;

/** Quotes only what would be ambiguous, so each argument stays distinct. */
export function commandText({ file, args }: CommandSpec): string {
  return redact(
    [file, ...args]
      .map((part) =>
        /^[\w@%+=:,./\\-]+$/.test(part) ? part : JSON.stringify(part),
      )
      .join(" "),
  );
}

const full = (t: Translate, value: unknown) => ({
  summary: t("Full details"),
  text: redact(JSON.stringify(value, null, 2)),
});

const KINDS: Record<string, string> = {
  node: "Node.js",
  nextjs: "Next.js",
  react: "React",
  "react-vite": "React (Vite)",
  vite: "Vite",
  go: "Go",
  jvm: "Java (Maven)",
  gradle: "Gradle",
  "android-wrapper": "Gradle Wrapper",
  flutter: "Flutter",
  python: "Python",
  php: "PHP",
  rust: "Rust",
  dotnet: ".NET",
  compose: "Docker Compose",
  make: "Make",
  pnpm: "pnpm workspace",
  tasks: "VS Code Tasks",
  devcontainer: "Dev Container",
};

const ENGINES: Record<string, string> = {
  postgresql: "PostgreSQL",
  postgis: "PostGIS",
  mysql: "MySQL",
  mariadb: "MariaDB",
  mongodb: "MongoDB",
  redis: "Redis",
  valkey: "Valkey",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};

function detectionItem(t: Translate, found: Detection): ReportItem {
  const where = found.path || ".";
  const sure =
    found.confidence === "high" ? t("Confirmed") : t("Needs your review");
  const status = found.confidence === "high" ? "ready" : "busy";
  if (found.kind === "android-app")
    return {
      title: t("Android app"),
      status,
      badge: sure,
      lines: [where],
      facts: [
        [t("Module"), found.androidModule ?? "."],
        [t("Possible variants"), (found.androidVariants ?? []).join(", ")],
      ],
    };
  if (found.databaseEngine) {
    const source = {
      compose: t("Declared in Docker Compose"),
      dependency: t("Your code uses its driver; the server was not checked"),
      "sqlite-file": t("A SQLite file; no records were read"),
    }[found.databaseSource ?? "dependency"];
    return {
      title: t(
        "Database: {0}",
        ENGINES[found.databaseEngine] ?? found.databaseEngine,
      ),
      status,
      badge: sure,
      lines: [where, source],
    };
  }
  if (found.kind === "vivativo")
    return {
      title: t("Vivativo configuration"),
      status,
      badge: sure,
      lines: [where],
    };
  const facts: [string, string][] = [];
  if (found.packageManager)
    facts.push([t("Package manager"), found.packageManager]);
  if (found.scripts?.length)
    facts.push([t("Scripts"), redact(found.scripts.join(", "))]);
  return {
    title: KINDS[found.kind] ?? found.kind,
    status,
    badge: sure,
    lines: [where],
    facts,
  };
}

export function scanReport(
  t: Translate,
  workspaces: { label: string; detections: Detection[] }[],
): Report {
  const total = workspaces.reduce(
    (count, workspace) => count + workspace.detections.length,
    0,
  );
  return {
    eyebrow: t("Project analysis"),
    title: total
      ? t("This is what your project uses")
      : t("Nothing was recognized"),
    summary: t("Findings: {0}. Vivativo only read files; nothing ran.", total),
    sections: workspaces.map((workspace) => ({
      title: workspaces.length > 1 ? workspace.label : undefined,
      empty: t("No known project files were found in this folder."),
      items: workspace.detections.map((found) => detectionItem(t, found)),
    })),
  };
}

export interface PlanInput {
  root: string;
  profile: string;
  order: string[];
  services: Record<string, ServiceSpec>;
  windowsExecutables: ReadonlyMap<string, WindowsExecutable>;
}

function serviceItem(
  t: Translate,
  plan: PlanInput,
  id: string,
  position: number,
): ReportItem {
  const spec = plan.services[id]!;
  const main = serviceCommand(spec);
  const lines: string[] = [];
  const code: [string, string][] = [];
  const facts: [string, string][] = [[t("Folder"), spec.cwd]];
  if (spec.mode === "attach")
    lines.push(t("Connects to something already running; starts nothing."));
  if (spec.compose)
    lines.push(
      t(
        "Starts the {0} service of {1} with Docker Compose.",
        spec.compose.service,
        spec.compose.file,
      ),
    );
  if (main && spec.mode === "managed")
    code.push([t("Command"), commandText(main)]);
  if (spec.go?.args.length)
    code.push([
      t("Arguments of the built program"),
      commandText({ file: spec.go.package, args: spec.go.args }),
    ]);
  const windows = plan.windowsExecutables.get(id);
  if (windows && main)
    code.push([
      t("Windows program that will run"),
      commandText({
        file: windows.path,
        args: launchArguments(windows, main.args),
      }),
    ]);
  for (const check of healthCommands(spec.health))
    code.push([t("Readiness check command"), commandText(check)]);
  if (spec.dependsOn.length)
    facts.push([
      t("Waits for"),
      spec.dependsOn.map((dependency) => dependency.service).join(", "),
    ]);
  for (const check of spec.health
    ? "all" in spec.health
      ? spec.health.all
      : [spec.health]
    : []) {
    if (check.type === "http")
      facts.push([
        t("Ready when"),
        redact(t("{0} answers {1}", check.url, check.status)),
      ]);
    if (check.type === "tcp")
      facts.push([
        t("Ready when"),
        t("Port {0} accepts connections", check.port),
      ]);
  }
  if (spec.url) facts.push([t("Web address"), redact(spec.url)]);
  if (spec.migration)
    lines.push(
      t("This job changes data. It will ask for its own confirmation."),
    );
  return {
    title: `${position}. ${id}`,
    status: spec.migration ? "problem" : "off",
    badge: spec.migration
      ? t("Changes data")
      : spec.kind === "job"
        ? t("Runs once")
        : t("Service"),
    lines,
    facts,
    code,
    more: full(t, spec),
  };
}

export function planReport(t: Translate, plan: PlanInput): Report {
  return {
    eyebrow: t("Execution plan"),
    title: t("This is what will run"),
    summary: t(
      "Profile {0} in {1}. Steps: {2}. Nothing has run yet.",
      plan.profile,
      plan.root,
      plan.order.length,
    ),
    sections: [
      {
        note: t("In this order. Independent steps can run at the same time."),
        items: plan.order.map((id, index) =>
          serviceItem(t, plan, id, index + 1),
        ),
      },
    ],
  };
}

/** A build or reload plan: its main facts, and all of it folded below. */
export function detailsReport(
  t: Translate,
  title: string,
  facts: [string, string][],
  plan: unknown,
): Report {
  return {
    eyebrow: t("Review before you approve"),
    title,
    summary: t("Nothing has run yet."),
    sections: [
      {
        items: [
          {
            title,
            facts: facts.map(([name, value]) => [name, redact(value)]),
            more: full(t, plan),
          },
        ],
      },
    ],
  };
}

export function doctorReport(
  t: Translate,
  checks: DoctorCheck[],
  host: string,
): Report {
  const names: Record<CheckId, string> = {
    sdk: t("Android SDK"),
    emulator: t("Emulator tool"),
    commandLineTools: t("Command-line tools"),
    jdk: t("JDK"),
    systemImages: t("System images"),
    virtualDevices: t("Virtual devices"),
    connectedDevices: t("Connected devices"),
    acceleration: t("Hardware acceleration"),
  };
  const problems = checks.filter((check) => check.status === "problem").length;
  const skipped = checks.filter((check) => check.status === "skipped").length;
  return {
    eyebrow: t("Check of your computer"),
    title: problems
      ? t("Things to fix: {0}", problems)
      : skipped
        ? t("No problems in what could be checked")
        : t("Your computer is ready for Android"),
    summary: host,
    sections: [
      {
        // Problems come first: they are what the person has to act on.
        items: [...checks]
          .sort(
            (a, b) =>
              Number(b.status === "problem") - Number(a.status === "problem"),
          )
          .map((check) => {
            const problem = check.code
              ? describeError(new Error(check.code))
              : undefined;
            return {
              title: names[check.id],
              status: (
                { ok: "ready", problem: "problem", skipped: "off" } as const
              )[check.status],
              badge: {
                ok: t("Correct"),
                problem: t("Needs attention"),
                skipped: t("Not checked"),
              }[check.status],
              lines: check.detail ? [check.detail] : [],
              advice: problem
                ? `${t(problem.message)} ${t(problem.action)} (${problem.code})`
                : undefined,
            };
          }),
      },
    ],
  };
}

const imageItem = (t: Translate, image: SystemImage): ReportItem => ({
  title: t("Android API {0}", image.api),
  lines: [image.packageId],
});

export function imagesReport(
  t: Translate,
  sdk: string,
  installed: SystemImage[],
  compatible: SystemImage[],
): Report {
  return {
    eyebrow: t("Android images"),
    title: compatible.length
      ? t("Images that fit your app: {0}", compatible.length)
      : t("No installed image matches the selected requirements"),
    summary: sdk,
    sections: [
      {
        title: t("They fit"),
        empty: t("Install a matching image with Android Studio's SDK Manager."),
        items: compatible.map((image) => ({
          ...imageItem(t, image),
          status: "ready" as const,
        })),
      },
      {
        title: t("Also installed"),
        empty: t("There are no other images."),
        items: installed
          .filter(
            (image) =>
              !compatible.some((item) => item.packageId === image.packageId),
          )
          .map((image) => imageItem(t, image)),
      },
    ],
  };
}

export function avdsReport(t: Translate, avds: string[]): Report {
  return {
    eyebrow: t("Emulators"),
    title: t("Emulators installed here: {0}", avds.length),
    summary: t("Use Start emulator to turn one on."),
    sections: [
      {
        empty: t("There are none yet. Use Create emulator."),
        items: avds.map((name) => ({ title: name })),
      },
    ],
  };
}
