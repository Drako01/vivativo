/**
 * What the Control Panel offers at each moment. It mirrors the checks of the
 * commands so the panel can explain them before a click; the commands still
 * enforce them.
 */

export const PANEL_TABS = [
  {
    id: "project",
    groups: [
      {
        id: "run",
        actions: ["start", "stop", "restart", "web", "serviceLogs"],
      },
      { id: "reload", actions: ["toggleReload", "serviceReload"] },
      { id: "setup", actions: ["scan", "generateManifest", "review"] },
    ],
  },
  {
    id: "android",
    groups: [
      {
        id: "emulator",
        actions: [
          "android",
          "bootAvd",
          "createAvd",
          "listAvds",
          "androidImages",
        ],
      },
      {
        id: "app",
        actions: ["buildAndroid", "deployAndroid", "androidSmartReload"],
      },
      {
        id: "screen",
        actions: [
          "androidLiveView",
          "androidSnapshot",
          "androidSaveScreenshot",
          "androidNavigate",
          "androidExternalViewer",
        ],
      },
      { id: "logs", actions: ["androidFollowLogcat", "androidLogcat"] },
    ],
  },
  {
    id: "data",
    groups: [
      {
        id: "database",
        actions: ["inspectDatabase", "databaseCredentials", "composePull"],
      },
    ],
  },
  {
    id: "help",
    groups: [{ id: "support", actions: ["doctor", "exportDiagnostics"] }],
  },
] as const;

export type PanelTab = (typeof PANEL_TABS)[number]["id"];
export type PanelGroup = (typeof PANEL_TABS)[number]["groups"][number]["id"];
export type PanelAction =
  (typeof PANEL_TABS)[number]["groups"][number]["actions"][number];

export const PANEL_ACTIONS: readonly PanelAction[] = PANEL_TABS.flatMap((tab) =>
  tab.groups.flatMap((group): readonly PanelAction[] => group.actions),
);

/** Actions that stay available in Restricted Mode. */
export const READ_ONLY_ACTIONS: readonly PanelAction[] = [
  "scan",
  "generateManifest",
  "review",
  "doctor",
  "stop",
  "exportDiagnostics",
  "serviceLogs",
];

export type ServiceStatus = "ready" | "busy" | "problem" | "off";

export function serviceStatus(phase: string): ServiceStatus {
  if (phase === "ready") return "ready";
  if (phase === "failed" || phase === "degraded") return "problem";
  if (phase === "idle" || phase === "stopped") return "off";
  return "busy";
}

export interface PanelFacts {
  trusted: boolean;
  /** A workspace folder is open. */
  folder: boolean;
  /** vivativo.yaml or vivativo.json exists. */
  configured: boolean;
  running: boolean;
  /** Services ran in this window, so there are logs to read. */
  ran: boolean;
  /** A running service declares a web address. */
  web: boolean;
  /** An emulator is selected. */
  emulator: boolean;
  managedEmulator: boolean;
  /** Anything "stop" would end. */
  active: boolean;
  reload: boolean;
  androidReloading: boolean;
  logFollowing: boolean;
  viewerOpen: boolean;
}

export type UnavailableReason =
  | "restricted"
  | "noFolder"
  | "noConfig"
  | "alreadyRunning"
  | "notRunning"
  | "nothingToStop"
  | "reloadOn"
  | "reloadOff"
  | "noRun"
  | "noWeb"
  | "noEmulator"
  | "managedEmulator";

const TOGGLES = {
  toggleReload: "reload",
  androidSmartReload: "androidReloading",
  androidFollowLogcat: "logFollowing",
  androidExternalViewer: "viewerOpen",
} as const satisfies Partial<Record<PanelAction, keyof PanelFacts>>;

export type ToggleAction = keyof typeof TOGGLES;
export const TOGGLE_ACTIONS = Object.keys(TOGGLES) as ToggleAction[];

const NEEDS_EMULATOR: readonly PanelAction[] = [
  "deployAndroid",
  "androidSmartReload",
  "androidLiveView",
  "androidSnapshot",
  "androidSaveScreenshot",
  "androidNavigate",
  "androidExternalViewer",
  "androidFollowLogcat",
  "androidLogcat",
];

type Requirement = [(facts: PanelFacts) => boolean, UnavailableReason];

const configured: Requirement = [(facts) => facts.configured, "noConfig"];
const running: Requirement = [(facts) => facts.running, "notRunning"];

const REQUIREMENTS: Partial<Record<PanelAction, Requirement[]>> = {
  review: [configured],
  composePull: [configured],
  start: [configured, [(facts) => !facts.running, "alreadyRunning"]],
  restart: [running, [(facts) => !facts.reload, "reloadOn"]],
  toggleReload: [running],
  serviceReload: [[(facts) => facts.reload, "reloadOff"]],
  web: [running, [(facts) => facts.web, "noWeb"]],
  bootAvd: [[(facts) => !facts.managedEmulator, "managedEmulator"]],
};

/** Why an action cannot be used now, or undefined when it can. */
export function unavailable(
  action: PanelAction,
  facts: PanelFacts,
): UnavailableReason | undefined {
  // Whatever is on can always be turned off.
  if (action in TOGGLES && facts[TOGGLES[action as ToggleAction]]) return;
  if (action === "stop") return facts.active ? undefined : "nothingToStop";
  if (!facts.trusted && !READ_ONLY_ACTIONS.includes(action))
    return "restricted";
  if (action === "serviceLogs") return facts.ran ? undefined : "noRun";
  if (!facts.folder) return "noFolder";
  if (NEEDS_EMULATOR.includes(action) && !facts.emulator) return "noEmulator";
  return REQUIREMENTS[action]?.find(([met]) => !met(facts))?.[1];
}

export type NextStepId =
  | "openFolder"
  | "restricted"
  | "configure"
  | "start"
  | "starting"
  | "attention"
  | "running";

/** Where the project is on its way: set up, then start, then running. */
export const STAGE_COUNT = 3;
const STAGES: Record<NextStepId, number> = {
  openFolder: 0,
  restricted: 0,
  configure: 0,
  start: 1,
  starting: 1,
  attention: 2,
  running: 2,
};

export interface NextStep {
  id: NextStepId;
  /** The stage being worked on, from 0, and how many are complete. */
  stage: number;
  done: number;
  /** The single recommended action. */
  primary?: PanelAction;
  secondary: PanelAction[];
}

type Recommendation = Omit<NextStep, "stage" | "done">;

function recommend(
  facts: PanelFacts,
  services: readonly { status: ServiceStatus }[],
): Recommendation {
  if (facts.running) {
    if (services.some((service) => service.status === "problem"))
      return { id: "attention", primary: "serviceLogs", secondary: ["stop"] };
    if (services.some((service) => service.status === "busy"))
      return { id: "starting", secondary: ["serviceLogs", "stop"] };
    return facts.web
      ? { id: "running", primary: "web", secondary: ["serviceLogs", "stop"] }
      : { id: "running", primary: "serviceLogs", secondary: ["stop"] };
  }
  if (!facts.folder) return { id: "openFolder", secondary: [] };
  if (!facts.trusted)
    return { id: "restricted", primary: "scan", secondary: [] };
  if (!facts.configured)
    return {
      id: "configure",
      primary: "generateManifest",
      secondary: ["scan"],
    };
  return { id: "start", primary: "start", secondary: ["review"] };
}

/** The one thing worth doing now, given what is already done. */
export function nextStep(
  facts: PanelFacts,
  services: readonly { status: ServiceStatus }[],
): NextStep {
  const step = recommend(facts, services);
  const stage = STAGES[step.id];
  // Running with everything ready completes the last stage too.
  return { ...step, stage, done: step.id === "running" ? STAGE_COUNT : stage };
}

export interface PanelView {
  unavailable: Partial<Record<PanelAction, UnavailableReason>>;
  on: ToggleAction[];
  next: NextStep;
}

export function panelView(
  facts: PanelFacts,
  services: readonly { status: ServiceStatus }[],
): PanelView {
  return {
    unavailable: Object.fromEntries(
      PANEL_ACTIONS.flatMap((action) => {
        const reason = unavailable(action, facts);
        return reason ? [[action, reason]] : [];
      }),
    ),
    on: TOGGLE_ACTIONS.filter((action) => facts[TOGGLES[action]]),
    next: nextStep(facts, services),
  };
}
