import { validateScreenshot } from "../../adapter-android/src/screenshot";

export function snapshotHtml(bytes: Buffer, label: string): string {
  validateScreenshot(bytes);
  const safe = label
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';"></head><body style="display:grid;place-items:center;margin:0;min-height:100vh"><img alt="${safe}" style="max-width:100%;max-height:100vh" src="data:image/png;base64,${bytes.toString("base64")}"></body></html>`;
}
