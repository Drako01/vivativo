import { test } from "node:test";
import assert from "node:assert/strict";
import {
  controlPanelHtml,
  isDetachRequest,
  languageRequest,
  panelAction,
  type PanelLabels,
} from "../packages/extension/src/control-panel-html";
import { PANEL_ACTIONS } from "../packages/extension/src/control-panel-model";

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
    brand: "</script><script>unexpected()</script>",
  } as unknown as PanelLabels;
  const nonce = "a".repeat(32);
  const html = controlPanelHtml(nonce, labels);
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("script-src 'nonce-" + nonce + "'"));
  assert.ok(!html.includes(labels.brand));
  assert.ok(html.includes("textContent"));
  assert.ok(!html.includes("innerHTML"));
  // Inline style attributes would be blocked by the policy.
  assert.ok(!/<[^>]+\sstyle=/.test(html));
  assert.ok(html.includes("minmax(min(100%,270px),1fr)"));
  assert.throws(() => controlPanelHtml("invalid", labels), /nonce-invalid/);
});

test("the page script is valid JavaScript", () => {
  const html = controlPanelHtml("a".repeat(32), {} as PanelLabels);
  const script = /<script[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!;
  assert.doesNotThrow(() => new Function(script));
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

test("every class in the page markup has a style rule", () => {
  // A rule lost while moving styles shows hidden text or breaks the layout.
  const html = controlPanelHtml("a".repeat(32), {} as PanelLabels);
  const style = /<style[^>]*>([\s\S]*?)<\/style>/.exec(html)![1]!;
  const markup = html.slice(html.indexOf("<body"), html.indexOf("<script"));
  const used = [...markup.matchAll(/ class="([^"]+)"/g)].flatMap((match) =>
    match[1]!.split(" "),
  );
  assert.ok(used.includes("visually-hidden"));
  for (const name of used)
    assert.match(style, new RegExp(`\.${name}(?![\w-])`), name);
});
