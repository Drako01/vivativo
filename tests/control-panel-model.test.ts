import { test } from "node:test";
import assert from "node:assert/strict";
import {
  nextStep,
  PANEL_ACTIONS,
  panelView,
  READ_ONLY_ACTIONS,
  serviceStatus,
  STAGE_COUNT,
  unavailable,
  type PanelFacts,
} from "../packages/extension/src/control-panel-model";

const idle: PanelFacts = {
  trusted: true,
  folder: true,
  configured: true,
  running: false,
  ran: false,
  web: false,
  emulator: false,
  managedEmulator: false,
  active: false,
  reload: false,
  androidReloading: false,
  logFollowing: false,
  viewerOpen: false,
};
const facts = (changes: Partial<PanelFacts>) => ({ ...idle, ...changes });

test("each action has exactly one place in the panel", () => {
  assert.equal(new Set(PANEL_ACTIONS).size, PANEL_ACTIONS.length);
  assert.equal(PANEL_ACTIONS.length, 30);
});

test("the panel recommends one step that can actually be used", () => {
  const ready = { status: "ready" as const };
  const cases: [
    Partial<PanelFacts>,
    { status: "ready" | "busy" | "problem" }[],
    string,
    string?,
  ][] = [
    [{ folder: false, configured: false }, [], "openFolder"],
    [{ trusted: false }, [], "restricted", "scan"],
    [{ configured: false }, [], "configure", "generateManifest"],
    [{}, [], "start", "start"],
    [
      { running: true, ran: true, active: true },
      [{ status: "busy" }],
      "starting",
    ],
    [
      { running: true, ran: true, active: true },
      [ready, { status: "problem" }],
      "attention",
      "serviceLogs",
    ],
    [
      { running: true, ran: true, active: true },
      [ready],
      "running",
      "serviceLogs",
    ],
    [
      { running: true, ran: true, active: true, web: true },
      [ready],
      "running",
      "web",
    ],
  ];
  for (const [changes, services, id, primary] of cases) {
    const state = facts(changes);
    const step = nextStep(state, services);
    assert.equal(step.id, id);
    assert.equal(step.primary, primary, id);
    for (const action of [step.primary, ...step.secondary])
      if (action)
        assert.equal(unavailable(action, state), undefined, id + " " + action);
  }
});

test("the progress shows what is done and where the project is", () => {
  const progress = (
    changes: Partial<PanelFacts>,
    status?: "busy" | "ready",
  ) => {
    const step = nextStep(facts(changes), status ? [{ status }] : []);
    return [step.stage, step.done];
  };
  assert.deepEqual(progress({ configured: false }), [0, 0]);
  assert.deepEqual(progress({}), [1, 1]);
  assert.deepEqual(progress({ running: true }, "busy"), [1, 1]);
  assert.deepEqual(progress({ running: true }, "ready"), [2, STAGE_COUNT]);
});

test("an unavailable action says what is missing", () => {
  const reason = (
    action: Parameters<typeof unavailable>[0],
    changes: Partial<PanelFacts> = {},
  ) => unavailable(action, facts(changes));
  assert.equal(reason("stop"), "nothingToStop");
  assert.equal(reason("start", { configured: false }), "noConfig");
  assert.equal(reason("start", { running: true }), "alreadyRunning");
  assert.equal(reason("restart"), "notRunning");
  assert.equal(reason("restart", { running: true, reload: true }), "reloadOn");
  assert.equal(reason("serviceReload"), "reloadOff");
  assert.equal(reason("web", { running: true }), "noWeb");
  assert.equal(reason("serviceLogs"), "noRun");
  assert.equal(reason("deployAndroid"), "noEmulator");
  assert.equal(reason("deployAndroid", { emulator: true }), undefined);
  assert.equal(reason("bootAvd", { managedEmulator: true }), "managedEmulator");
  assert.equal(reason("scan", { folder: false }), "noFolder");
  // A SQLite file can be inspected without a configuration.
  assert.equal(reason("inspectDatabase", { configured: false }), undefined);
});

test("Restricted Mode keeps only read-only actions", () => {
  const state = facts({ trusted: false, active: true, ran: true });
  for (const action of PANEL_ACTIONS)
    assert.equal(
      unavailable(action, state) === "restricted",
      !READ_ONLY_ACTIONS.includes(action),
      action,
    );
});

test("what is on can always be turned off", () => {
  const view = panelView(
    facts({
      trusted: false,
      folder: false,
      reload: true,
      androidReloading: true,
      logFollowing: true,
      viewerOpen: true,
      active: true,
    }),
    [],
  );
  assert.deepEqual(view.on, [
    "toggleReload",
    "androidSmartReload",
    "androidFollowLogcat",
    "androidExternalViewer",
  ]);
  for (const action of [...view.on, "stop" as const])
    assert.equal(view.unavailable[action], undefined, action);
});

test("service phases map to the four states the panel draws", () => {
  assert.deepEqual(
    [
      "ready",
      "failed",
      "degraded",
      "idle",
      "stopped",
      "starting",
      "reloading",
      "waiting-ready",
      "stopping",
    ].map(serviceStatus),
    [
      "ready",
      "problem",
      "problem",
      "off",
      "off",
      "busy",
      "busy",
      "busy",
      "busy",
    ],
  );
});
