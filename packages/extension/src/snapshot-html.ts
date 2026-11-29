import { validateScreenshot } from "../../adapter-android/src/screenshot";
import { escapeHtml } from "./report-html";
import { BRAND_MARK, STAGE_STYLE } from "./webview-theme";

/** One picture of the emulator screen. No script, nothing loaded. */
export function snapshotHtml(
  nonce: string,
  bytes: Buffer,
  label: string,
): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("snapshot-nonce-invalid");
  validateScreenshot(bytes);
  const safe = escapeHtml(label);
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}';"><meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${STAGE_STYLE}
main { flex:1; min-height:0; max-width:none; width:100%; display:flex; justify-content:center; align-items:center; padding:16px; }
img { max-width:100%; max-height:100%; border-radius:12px; box-shadow:var(--shadow); }
</style></head><body><header class="bar">${BRAND_MARK}<h1>${safe}</h1></header><main><img alt="${safe}" src="data:image/png;base64,${bytes.toString("base64")}"></main></body></html>`;
}
