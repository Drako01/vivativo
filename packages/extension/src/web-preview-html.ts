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

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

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
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${escape(origin)}; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}';">
<style nonce="${nonce}">
html,body { height:100%; margin:0; }
body { display:flex; flex-direction:column; color:var(--vscode-foreground); background:var(--vscode-editor-background); font-family:var(--vscode-font-family); }
header { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px; }
header span { overflow-wrap:anywhere; flex:1; }
button { min-height:32px; padding:4px 12px; font:inherit; color:var(--vscode-button-foreground); background:var(--vscode-button-background); border:1px solid var(--vscode-button-border,transparent); }
button:focus-visible { outline:2px solid var(--vscode-focusBorder); outline-offset:2px; }
p { margin:0 8px 8px; color:var(--vscode-descriptionForeground); }
iframe { flex:1; width:100%; border:0; background:#fff; }
</style></head>
<body>
<header><span>${escape(url)}</span><button id="reload" type="button">${escape(labels.reload)}</button><button id="browser" type="button">${escape(labels.browser)}</button></header>
<p>${escape(labels.hint)}</p>
<iframe id="page" title="${escape(labels.frame)}" src="${escape(url)}" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const frame = document.getElementById("page");
document.getElementById("reload").addEventListener("click", () => { frame.src = frame.getAttribute("src"); });
document.getElementById("browser").addEventListener("click", () => vscode.postMessage({kind:"open-browser"}));
</script></body></html>`;
}
