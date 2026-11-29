import { test } from "node:test";
import assert from "node:assert/strict";
import {
  controlPanelHtml,
  isDetachRequest,
  languageRequest,
  panelAction,
  type PanelLabels,
} from "../packages/extension/src/control-panel-html";
import { previewHtml } from "../packages/extension/src/preview-html";
import { snapshotHtml } from "../packages/extension/src/snapshot-html";
import { reportHtml } from "../packages/extension/src/report-html";
import {
  webPreviewHtml,
  webPreviewMessage,
} from "../packages/extension/src/web-preview-html";
import { parsePreviewInput } from "../packages/device-bridge/src/preview-input";
import { parsePreviewReply } from "../packages/device-bridge/src/decoder-wire";

const nonce = "c".repeat(32);
const hostile = "</script><img src=x onerror=alert(1)>";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=",
  "base64",
);

const pages = {
  panel: controlPanelHtml(nonce, {
    brand: hostile,
  } as unknown as PanelLabels),
  liveView: previewHtml(nonce, {
    waiting: hostile,
    live: "l",
    unsupported: "u",
    failed: "f",
    screen: "s",
  }),
  webPreview: webPreviewHtml(nonce, "http://127.0.0.1:3000/", {
    reload: hostile,
    browser: "b",
    hint: "h",
    frame: "f",
  }),
  report: reportHtml(nonce, {
    eyebrow: hostile,
    title: hostile,
    summary: hostile,
    sections: [{ title: hostile, items: [{ title: hostile }] }],
  }),
  snapshot: snapshotHtml(nonce, png, hostile),
};

test("every Webview denies by default and allows no remote script", () => {
  for (const [name, html] of Object.entries(pages)) {
    const policy = /Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1];
    assert.ok(policy, name);
    assert.match(policy, /^default-src 'none';/, name);
    assert.doesNotMatch(policy, /unsafe-eval|\*|https:|data: 'unsafe/, name);
    const script = /script-src ([^;]+)/.exec(policy)?.[1];
    // A page without scripts leaves them to the default, which denies.
    assert.ok(!script || script.trim() === `'nonce-${nonce}'`, name);
    assert.ok(!html.includes(hostile), name + " escaped its text");
    for (const tag of html.matchAll(/<script\b([^>]*)>/g))
      assert.match(tag[1]!, new RegExp(`nonce="${nonce}"`), name);
  }
});

test("no message parser accepts malformed or privileged input", () => {
  const junk: unknown[] = [
    null,
    undefined,
    0,
    "start",
    [],
    {},
    { action: "workbench.action.terminal.sendSequence" },
    { action: "start", args: ["x"] },
    { kind: "exec", command: "adb" },
    { kind: "open-browser", url: "http://example.com" },
    { kind: "ack", seq: -1 },
    { kind: "ack", seq: 1.5 },
    { kind: "ready", extra: true },
    { kind: "key", key: "constructor" },
    { kind: "text", text: "rm -rf" },
    { kind: "touch", action: "down", generation: 1 },
    { __proto__: { action: "start" } },
    JSON.parse('{"__proto__":{"action":"start"}}'),
    { detach: "true" },
  ];
  for (const value of junk) {
    const label = JSON.stringify(value) ?? String(value);
    assert.equal(panelAction(value), undefined, label);
    assert.equal(isDetachRequest(value), false, label);
    assert.equal(languageRequest(value), undefined, label);
    assert.equal(webPreviewMessage(value), undefined, label);
    assert.equal(parsePreviewInput(value), undefined, label);
    assert.equal(parsePreviewReply(value), undefined, label);
  }
});
