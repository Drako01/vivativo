import { test } from "node:test";
import assert from "node:assert/strict";
import {
  controlPanelHtml,
  isDetachRequest,
  languageRequest,
  PANEL_ACTIONS,
  panelAction,
  type PanelLabels,
} from "../packages/extension/src/control-panel-html";

test("control panel dispatches only named actions without arguments", () => {
  for (const action of PANEL_ACTIONS)
    assert.equal(panelAction({ action }), action);
  for (const value of [
    null,
    [],
    { action: "workbench.action.closeSidebar" },
    { action: "start", args: ["unreviewed"] },
    { action: "__proto__" },
    { action: "constructor" },
  ])
    assert.equal(panelAction(value), undefined);
});

test("control panel has a restrictive CSP and escaped labels", () => {
  const labels = {
    title: "</script><script>unexpected()</script>",
    groups: [],
    actions: {},
  } as unknown as PanelLabels;
  const nonce = "a".repeat(32);
  const html = controlPanelHtml(nonce, labels);
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("script-src 'nonce-" + nonce + "'"));
  assert.ok(!html.includes(labels.title));
  assert.ok(html.includes("textContent"));
  assert.ok(html.includes("minmax(min(100%,240px),1fr)"));
  assert.throws(() => controlPanelHtml("invalid", labels), /nonce-invalid/);
});

test("detach accepts only its fixed layout request", () => {
  assert.equal(isDetachRequest({ detach: true }), true);
  assert.equal(isDetachRequest({ detach: false }), false);
  assert.equal(isDetachRequest({ detach: true, action: "start" }), false);
  assert.equal(isDetachRequest({ action: "detach" }), false);
  assert.equal(isDetachRequest(null), false);
});

test("the page can only ask for a language Vivativo ships", () => {
  assert.equal(languageRequest({ language: "es" }), "es");
  assert.equal(languageRequest({ language: "auto" }), "auto");
  for (const value of [
    null,
    { language: "fr" },
    { language: "es", action: "start" },
    { action: "es" },
  ])
    assert.equal(languageRequest(value), undefined);
});
