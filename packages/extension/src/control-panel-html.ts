import { languageChoice, LANGUAGES, type Language } from "./messages";

export const PANEL_ACTIONS = [
  "scan",
  "generateManifest",
  "review",
  "start",
  "stop",
  "restart",
  "toggleReload",
  "serviceReload",
  "androidSmartReload",
  "web",
  "doctor",
  "android",
  "androidImages",
  "listAvds",
  "createAvd",
  "bootAvd",
  "buildAndroid",
  "deployAndroid",
  "androidLiveView",
  "androidExternalViewer",
  "androidSnapshot",
  "androidSaveScreenshot",
  "androidNavigate",
  "androidLogcat",
  "androidFollowLogcat",
  "databaseCredentials",
  "inspectDatabase",
  "composePull",
  "exportDiagnostics",
  "serviceLogs",
] as const;

export type PanelAction = (typeof PANEL_ACTIONS)[number];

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

/** The value of a request that carries exactly one named property. */
export function soleProperty(value: unknown, name: string): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== name) return;
  return (value as Record<string, unknown>)[name];
}

export function panelAction(value: unknown): PanelAction | undefined {
  const requested = soleProperty(value, "action");
  return PANEL_ACTIONS.find((action) => action === requested);
}

export function isDetachRequest(value: unknown): boolean {
  return soleProperty(value, "detach") === true;
}

/** The only other request the page can make: show Vivativo in a language. */
export function languageRequest(value: unknown): Language | undefined {
  return languageChoice(soleProperty(value, "language"));
}

export interface PanelState {
  trusted: boolean;
  workspace: string;
  device: string;
  profile: string;
  reload: boolean;
  androidReload: string;
  services: {
    name: string;
    phase: string;
    ownership: string;
    reload?: string;
    dependsOn?: string;
    problem?: string;
  }[];
  /** Emulators from the last query, already worded for the reader. */
  devices?: string[];
  /** Active screen views and log streams; none of them is the emulator. */
  views?: string[];
  resources?: { text: string; high: boolean };
}

export interface PanelLabels {
  title: string;
  description: string;
  detach: string;
  detachHint: string;
  language: string;
  languageAuto: string;
  selectedLanguage: Language;
  workspace: string;
  device: string;
  profile: string;
  reload: string;
  androidReload: string;
  services: string;
  devices: string;
  noDevices: string;
  views: string;
  noViews: string;
  resources: string;
  restricted: string;
  empty: string;
  on: string;
  off: string;
  unset: string;
  groups: string[];
  actions: Record<PanelAction, string>;
}

const template = `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__NONCE__'; style-src 'nonce-__NONCE__';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="__NONCE__">
* { box-sizing:border-box; }
body { margin:0; padding:clamp(16px,4vw,48px); color:var(--vscode-foreground); background:var(--vscode-editor-background); font-family:var(--vscode-font-family); font-size:var(--vscode-font-size); }
main { max-width:1200px; margin:auto; }
h1 { font-size:clamp(24px,4vw,36px); margin:0 0 8px; }
h2 { font-size:1.25em; margin:0 0 12px; }
p { line-height:1.5; }
section { border:1px solid var(--vscode-panel-border); padding:20px; margin:16px 0; border-radius:8px; }
#summary,#groups { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr)); gap:16px; }
#summary { margin:20px 0; }
#summary div { padding:12px; border:1px solid var(--vscode-panel-border); border-radius:6px; overflow-wrap:anywhere; }
#summary strong { display:block; margin-bottom:6px; }
#groups section { margin:0; }
#detach { width:auto; display:inline-block; }
#detachHint { color:var(--vscode-descriptionForeground); }
select { min-height:32px; padding:4px 8px; font:inherit; color:var(--vscode-dropdown-foreground); background:var(--vscode-dropdown-background); border:1px solid var(--vscode-dropdown-border,var(--vscode-panel-border)); border-radius:4px; }
select:focus-visible { outline:2px solid var(--vscode-focusBorder); outline-offset:2px; }
button { display:block; width:100%; text-align:left; min-height:40px; padding:10px 12px; margin:8px 0; border:1px solid var(--vscode-button-border,transparent); border-radius:4px; color:var(--vscode-button-foreground); background:var(--vscode-button-background); font:inherit; cursor:pointer; overflow-wrap:anywhere; }
button:hover { background:var(--vscode-button-hoverBackground); }
button:focus-visible { outline:2px solid var(--vscode-focusBorder); outline-offset:2px; }
button:disabled { opacity:.55; cursor:default; }
li { margin:8px 0; overflow-wrap:anywhere; }
#notice,.warning { color:var(--vscode-editorWarning-foreground); }
</style></head>
<body><main><header><h1 id="title"></h1><p id="description"></p><button id="detach" type="button" disabled></button><p id="detachHint"></p><label id="languageLabel" for="language"></label> <select id="language"></select></header>
<p id="notice" role="status"></p>
<div id="summary"></div><div id="groups"></div>
<section aria-labelledby="serviceHeading"><h2 id="serviceHeading"></h2><ul id="serviceList"></ul></section>
<section aria-labelledby="deviceHeading"><h2 id="deviceHeading"></h2><ul id="deviceList"></ul></section>
<section aria-labelledby="viewHeading"><h2 id="viewHeading"></h2><ul id="viewList"></ul></section>
<section aria-labelledby="resourceHeading"><h2 id="resourceHeading"></h2><p id="resourceText"></p></section>
</main><script nonce="__NONCE__">
const labels = __LABELS__;
const api = acquireVsCodeApi();
const el = id => document.getElementById(id);
const groups = [
  ["scan","generateManifest","review","start","stop","restart"],
  ["toggleReload","serviceReload","androidSmartReload","web","doctor","serviceLogs","exportDiagnostics"],
  ["android","androidImages","listAvds","createAvd","bootAvd","buildAndroid","deployAndroid"],
  ["androidLiveView","androidExternalViewer","androidSnapshot","androidSaveScreenshot","androidNavigate","androidLogcat","androidFollowLogcat"],
  ["databaseCredentials","inspectDatabase","composePull"]
];
let state;
let busy = false;
const buttons = [];
el("title").textContent = labels.title;
el("description").textContent = labels.description;
el("detach").textContent = labels.detach;
el("detachHint").textContent = labels.detachHint;
el("detach").addEventListener("click", () => api.postMessage({detach:true}));
el("languageLabel").textContent = labels.language;
// Each language is named in itself, so it can be found from any other.
const languageNames = {auto:labels.languageAuto, es:"Español", en:"English", "pt-br":"Português (Brasil)"};
for (const value of __LANGUAGES__) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = languageNames[value];
  el("language").append(option);
}
el("language").value = labels.selectedLanguage;
el("language").addEventListener("change", event => api.postMessage({language:event.target.value}));
el("serviceHeading").textContent = labels.services;
el("deviceHeading").textContent = labels.devices;
el("viewHeading").textContent = labels.views;
el("resourceHeading").textContent = labels.resources;
function list(id, texts, empty) {
  el(id).replaceChildren();
  for (const text of texts.length ? texts : [empty]) {
    const item = document.createElement("li");
    item.textContent = text;
    el(id).append(item);
  }
}
for (const [index, actions] of groups.entries()) {
  const section = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = labels.groups[index];
  section.append(heading);
  for (const action of actions) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = labels.actions[action];
    button.disabled = true;
    button.addEventListener("click", () => {
      if (button.disabled || busy) return;
      busy = true;
      updateButtons();
      api.postMessage({action});
    });
    buttons.push({button,action});
    section.append(button);
  }
  el("groups").append(section);
}
const readOnly = new Set(__READ_ONLY__);
function updateButtons() {
  for (const {button,action} of buttons) {
    button.disabled = busy || !state || (!state.trusted && !readOnly.has(action));
  }
}
function render(next) {
  state = next;
  el("detach").disabled = false;
  el("notice").textContent = state.trusted ? "" : labels.restricted;
  el("summary").replaceChildren();
  for (const [name,value] of [
    [labels.workspace,state.workspace],
    [labels.device,state.device],
    [labels.profile,state.profile],
    [labels.reload,state.reload ? labels.on : labels.off],
    [labels.androidReload,state.androidReload]
  ]) {
    const box = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = name;
    box.append(title,document.createTextNode(value || labels.unset));
    el("summary").append(box);
  }
  list("serviceList", state.services.map(service =>
    [service.name,service.phase,service.ownership,service.reload,service.dependsOn,service.problem].filter(Boolean).join(" · ")
  ), labels.empty);
  list("deviceList", state.devices || [], labels.noDevices);
  list("viewList", state.views || [], labels.noViews);
  const resources = el("resourceText");
  resources.textContent = state.resources ? state.resources.text : "";
  resources.className = state.resources && state.resources.high ? "warning" : "";
  updateButtons();
}
window.addEventListener("message", ({data}) => {
  if (!data || typeof data !== "object") return;
  if (data.kind === "state") render(data.state);
  if (data.kind === "done") { busy = false; updateButtons(); }
});
api.postMessage({ready:true});
</script></body></html>`;

export function controlPanelHtml(nonce: string, labels: PanelLabels): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("panel-nonce-invalid");
  const safe = JSON.stringify(labels).replace(/</g, "\\u003c");
  return template
    .replaceAll("__NONCE__", nonce)
    .replace("__READ_ONLY__", JSON.stringify(READ_ONLY_ACTIONS))
    .replace("__LANGUAGES__", JSON.stringify(LANGUAGES))
    .replace("__LABELS__", () => safe);
}
