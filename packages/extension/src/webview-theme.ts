/**
 * What every Vivativo view shares: the brand mark, colors, buttons, rows and
 * status labels. Surfaces and text come from the VS Code theme; the brand colors
 * accent decoration and state, so contrast follows the theme the user chose.
 */
export const BRAND_MARK = `<span class="logo"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M12 13 31 50" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><path d="M31 50 42 29h7l6-16" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>`;

export const THEME_STYLE = `
* { box-sizing:border-box; }
:root {
  --accent:#65E8AB; --accent-2:#39C8D1;
  --line:var(--vscode-widget-border,var(--vscode-panel-border,rgba(128,128,128,.35)));
  --card:var(--vscode-editorWidget-background,transparent);
  --muted:var(--vscode-descriptionForeground);
  --warn:var(--vscode-editorWarning-foreground);
  --tint:color-mix(in srgb,var(--accent) 13%,transparent);
  --shadow:0 1px 2px rgba(0,0,0,.18),0 8px 24px -12px rgba(0,0,0,.35);
}
body.vscode-light { --accent:#137C62; --accent-2:#087D88; --shadow:0 1px 2px rgba(16,42,42,.07),0 10px 28px -16px rgba(16,42,42,.28); }
body.vscode-high-contrast, body.vscode-high-contrast-light { --line:var(--vscode-contrastBorder); --card:transparent; --accent:var(--vscode-focusBorder); --accent-2:var(--vscode-focusBorder); --tint:transparent; --shadow:none; }
body { margin:0; padding:0 20px 28px; color:var(--vscode-foreground); background:var(--vscode-editor-background); font-family:var(--vscode-font-family); font-size:var(--vscode-font-size); line-height:1.5; -webkit-font-smoothing:antialiased; }
main { max-width:920px; margin:0 auto; }
[hidden] { display:none !important; }
h1,h2,h3,p { margin:0; }
button,select { font:inherit; }
button:focus-visible,select:focus-visible,summary:focus-visible,canvas:focus-visible { outline:2px solid var(--vscode-focusBorder); outline-offset:2px; }
.icon { width:18px; height:18px; flex:none; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }

.visually-hidden { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }

.logo { display:grid; place-items:center; flex:none; width:36px; height:36px; border-radius:10px; color:#65E8AB; background:#102A2A; }
.logo svg { width:24px; height:24px; }

.primary,.secondary { display:inline-flex; align-items:center; gap:8px; min-height:38px; padding:8px 18px; cursor:pointer; border-radius:10px; border:1px solid var(--vscode-button-border,transparent); transition:transform .12s ease,background-color .12s ease; }
.primary { color:var(--vscode-button-foreground); background:var(--vscode-button-background); font-weight:600; box-shadow:var(--shadow); }
.primary:hover:enabled { background:var(--vscode-button-hoverBackground); transform:translateY(-1px); }
.secondary { color:var(--vscode-button-secondaryForeground,var(--vscode-foreground)); background:var(--vscode-button-secondaryBackground,transparent); border-color:var(--vscode-button-border,var(--line)); }
.secondary:hover:enabled { background:var(--vscode-button-secondaryHoverBackground,var(--vscode-list-hoverBackground)); }
.primary:disabled,.secondary:disabled { opacity:.55; box-shadow:none; cursor:default; }

ul { margin:0; padding:0; list-style:none; }
.row { display:flex; gap:14px; align-items:center; padding:14px 16px; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow-wrap:anywhere; }
.row + .row { margin-top:8px; }
.row.empty { justify-content:center; padding:22px 16px; text-align:center; color:var(--muted); background:transparent; border-style:dashed; }
.row .text { flex:1; min-width:0; }
.row strong { display:block; font-weight:650; }
.row .detail { display:block; color:var(--muted); }
.row .error { display:block; margin-top:2px; color:var(--warn); }
.dot { flex:none; width:10px; height:10px; border-radius:50%; background:var(--state); box-shadow:0 0 0 4px color-mix(in srgb,var(--state) 20%,transparent); }
.pill { flex:none; padding:2px 10px; font-size:.88em; font-weight:600; border:1px solid color-mix(in srgb,var(--state) 55%,transparent); background:color-mix(in srgb,var(--state) 12%,transparent); border-radius:999px; }
.pill::first-letter { text-transform:uppercase; }
.ready { --state:var(--vscode-testing-iconPassed,var(--accent)); }
.busy { --state:var(--vscode-progressBar-background); }
.problem { --state:var(--warn); }
.row.problem { border-color:color-mix(in srgb,var(--warn) 55%,var(--line)); }
.off { --state:var(--muted); }
@media (prefers-reduced-motion:reduce) { * { animation:none !important; transition:none !important; } }
`;

/** A toolbar above one large picture: live screen, web page or snapshot. */
export const STAGE_STYLE = `${THEME_STYLE}
html,body { height:100%; }
body { display:flex; flex-direction:column; padding:0; }
.bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:10px 16px; border-bottom:1px solid var(--line); }
.bar .logo { width:28px; height:28px; border-radius:8px; }
.bar .logo svg { width:19px; height:19px; }
.bar h1 { font-size:15px; font-weight:650; }
.grow { flex:1; min-width:0; overflow-wrap:anywhere; }
.hint { padding:8px 16px 0; color:var(--muted); font-size:.93em; }
.hint:empty { display:none; }
`;
