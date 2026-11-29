import { escapeHtml } from "./report-html";
import { BRAND_MARK, STAGE_STYLE } from "./webview-theme";

export interface WebPreviewLabels {
  reload: string;
  browser: string;
  hint: string;
  frame: string;
}

export type WebPreviewMessage = "open-browser";

export function webPreviewMessage(
  value: unknown,
): WebPreviewMessage | undefined {
  if (
    value &&
    typeof value === "object" &&
    Object.keys(value).length === 1 &&
    "kind" in value &&
    value.kind === "open-browser"
  )
    return "open-browser";
}

/** Frames one loopback origin; nothing else may load. */
export function webPreviewHtml(
  nonce: string,
  url: string,
  labels: WebPreviewLabels,
): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("preview-nonce-invalid");
  const origin = new URL(url).origin;
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${escapeHtml(origin)}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}';">
<style nonce="${nonce}">${STAGE_STYLE}
.address { padding:4px 12px; font-family:var(--vscode-editor-font-family,monospace); font-size:.93em; background:var(--card); border:1px solid var(--line); border-radius:999px; }
.hint { padding-bottom:8px; }
iframe { flex:1; width:100%; border:0; border-top:1px solid var(--line); background:#fff; }
</style></head>
<body>
<header class="bar">${BRAND_MARK}<span class="grow"><span class="address">${escapeHtml(url)}</span></span><button class="secondary" id="reload" type="button">${escapeHtml(labels.reload)}</button><button class="secondary" id="browser" type="button">${escapeHtml(labels.browser)}</button></header>
<p class="hint">${escapeHtml(labels.hint)}</p>
<iframe id="page" title="${escapeHtml(labels.frame)}" src="${escapeHtml(url)}" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const frame = document.getElementById("page");
document.getElementById("reload").addEventListener("click", () => { frame.src = frame.getAttribute("src"); });
document.getElementById("browser").addEventListener("click", () => vscode.postMessage({kind:"open-browser"}));
</script></body></html>`;
}
