import { languageChoice, LANGUAGES, type Language } from "./messages";
import { PANEL_CLIENT } from "./control-panel-client";
import { PANEL_STYLE } from "./control-panel-style";
import { ACTION_ICONS, TAB_ICONS } from "./control-panel-icons";
import {
  PANEL_ACTIONS,
  PANEL_TABS,
  type NextStepId,
  type PanelAction,
  type PanelFacts,
  type PanelGroup,
  type PanelTab,
  type ServiceStatus,
  type ToggleAction,
  type UnavailableReason,
} from "./control-panel-model";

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

export interface PanelService {
  name: string;
  status: ServiceStatus;
  phase: string;
  ownership: string;
  reload?: string;
  dependsOn?: string;
  problem?: string;
}

export interface PanelState {
  facts: PanelFacts;
  workspace: string;
  device: string;
  profile: string;
  androidReload: string;
  services: PanelService[];
  /** Emulators from the last query, already worded for the reader. */
  devices?: string[];
  /** Active screen views and log streams; none of them is the emulator. */
  views?: string[];
  resources?: { text: string; high: boolean };
}

interface Described {
  name: string;
  hint: string;
}

export interface PanelLabels {
  brand: string;
  language: string;
  languageAuto: string;
  selectedLanguage: Language;
  detach: string;
  detachHint: string;
  noProject: string;
  nextEyebrow: string;
  live: string;
  progress: string;
  stages: [string, string, string];
  services: string;
  noServices: string;
  devices: string;
  noDevices: string;
  views: string;
  profile: string;
  androidReload: string;
  tabs: Record<PanelTab, string>;
  groups: Record<PanelGroup, Described>;
  actions: Record<PanelAction, Described>;
  /** Names of the switches while they are on. */
  toggled: Record<ToggleAction, string>;
  reasons: Record<UnavailableReason, string>;
  next: Record<NextStepId, { title: string; body: string }>;
}

const mark = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 13 31 50" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><path d="M31 50 42 29h7l6-16" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// Script data must not be able to close its element.
const data = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

export function controlPanelHtml(nonce: string, labels: PanelLabels): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("panel-nonce-invalid");
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${PANEL_STYLE}</style></head>
<body><main>
<header><span class="logo">${mark}</span><h1 id="brand"></h1><span id="project"></span><span class="spacer"></span>
<label class="visually-hidden" id="languageLabel" for="language"></label><select id="language"></select>
<button class="quiet" id="detach" type="button" disabled></button></header>
<section id="next" aria-labelledby="nextTitle"><div class="hero"><span class="medal" id="medal" aria-hidden="true"></span><div class="copy">
<p class="eyebrow"><span id="nextEyebrow"></span><span class="live" id="live" hidden></span></p>
<div role="status"><h2 id="nextTitle"></h2><p id="nextBody"></p></div><div id="nextActions"></div></div></div>
<ol id="stages"></ol></section>
<div id="tabs" role="tablist"></div>
<div id="panels"></div>
<footer id="resources"></footer>
</main><script nonce="${nonce}">
const labels = ${data(labels)};
const tabs = ${data(PANEL_TABS)};
const languages = ${data(LANGUAGES)};
const icons = ${data({ actions: ACTION_ICONS, tabs: TAB_ICONS })};
${PANEL_CLIENT}</script></body></html>`;
}
