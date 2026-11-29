/**
 * Control Panel styles. Surfaces and text come from the VS Code theme; the
 * brand colors accent decoration and state, so contrast follows the theme the
 * user chose.
 */
export const PANEL_STYLE = `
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
button:focus-visible,select:focus-visible { outline:2px solid var(--vscode-focusBorder); outline-offset:2px; }
.icon { width:18px; height:18px; flex:none; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
.visually-hidden { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }

header { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:20px 0 16px; }
.logo { display:grid; place-items:center; width:36px; height:36px; border-radius:10px; color:#65E8AB; background:#102A2A; }
.logo svg { width:24px; height:24px; }
h1 { font-size:19px; font-weight:650; letter-spacing:-.01em; }
#project { padding:2px 10px; font-size:.93em; color:var(--muted); background:var(--card); border:1px solid var(--line); border-radius:999px; overflow-wrap:anywhere; }
.spacer { flex:1; }
select { min-height:32px; max-width:100%; padding:4px 8px; color:var(--vscode-dropdown-foreground); background:var(--vscode-dropdown-background); border:1px solid var(--vscode-dropdown-border,var(--line)); border-radius:8px; }
.quiet { min-height:32px; padding:4px 12px; cursor:pointer; color:var(--vscode-foreground); background:transparent; border:1px solid var(--line); border-radius:8px; }
.quiet:hover { background:var(--vscode-list-hoverBackground); }

/* The one thing to do now. */
#next { position:relative; overflow:hidden; background:var(--card); border:1px solid var(--line); border-radius:18px; box-shadow:var(--shadow); }
#next::before { content:""; position:absolute; inset:0; pointer-events:none; background:radial-gradient(120% 140% at 100% 0%,color-mix(in srgb,var(--accent-2) 14%,transparent),transparent 55%),radial-gradient(90% 120% at 0% 0%,var(--tint),transparent 60%); }
#next.attention { border-color:color-mix(in srgb,var(--warn) 55%,var(--line)); }
#next.attention::before { background:radial-gradient(100% 130% at 0% 0%,color-mix(in srgb,var(--warn) 13%,transparent),transparent 60%); }
body.vscode-high-contrast #next::before, body.vscode-high-contrast-light #next::before { display:none; }
.hero { position:relative; display:flex; gap:18px; padding:24px; }
.medal { display:grid; place-items:center; flex:none; width:56px; height:56px; border-radius:16px; color:var(--accent); background:var(--tint); border:1px solid color-mix(in srgb,var(--accent) 40%,transparent); }
.medal .icon { width:28px; height:28px; }
.attention .medal { color:var(--warn); background:color-mix(in srgb,var(--warn) 13%,transparent); border-color:color-mix(in srgb,var(--warn) 45%,transparent); }
.copy { flex:1; min-width:0; }
.eyebrow { display:flex; align-items:center; gap:8px; color:var(--vscode-foreground); font-size:.82em; font-weight:600; text-transform:uppercase; letter-spacing:.08em; }
.live { display:inline-flex; align-items:center; gap:6px; padding:1px 9px; letter-spacing:.06em; border:1px solid color-mix(in srgb,var(--accent) 55%,transparent); background:var(--tint); border-radius:999px; }
.live::before { content:""; width:7px; height:7px; border-radius:50%; background:var(--accent); animation:pulse 1.8s ease-out infinite; }
h2 { margin:4px 0; font-size:23px; font-weight:650; letter-spacing:-.015em; line-height:1.25; }
#nextBody { max-width:60ch; color:var(--vscode-foreground); opacity:.85; font-size:1.04em; }
#nextActions { display:flex; flex-wrap:wrap; gap:10px; margin-top:16px; }
#nextActions:empty { display:none; }
.primary,.secondary { display:inline-flex; align-items:center; gap:8px; min-height:38px; padding:8px 18px; cursor:pointer; border-radius:10px; border:1px solid var(--vscode-button-border,transparent); transition:transform .12s ease,background-color .12s ease; }
.primary { color:var(--vscode-button-foreground); background:var(--vscode-button-background); font-weight:600; box-shadow:var(--shadow); }
.primary:hover:enabled { background:var(--vscode-button-hoverBackground); transform:translateY(-1px); }
.secondary { color:var(--vscode-button-secondaryForeground,var(--vscode-foreground)); background:var(--vscode-button-secondaryBackground,transparent); border-color:var(--vscode-button-border,var(--line)); }
.secondary:hover:enabled { background:var(--vscode-button-secondaryHoverBackground,var(--vscode-list-hoverBackground)); }
.primary:active:enabled,.secondary:active:enabled,.tile:active:enabled { transform:translateY(1px); }

#stages { position:relative; display:flex; margin:0; padding:12px 24px; list-style:none; border-top:1px solid var(--line); counter-reset:stage; }
#stages li { display:flex; flex:1; align-items:center; gap:8px; color:var(--vscode-foreground); counter-increment:stage; }
#stages li:last-child { flex:none; }
#stages li:not(:last-child)::after { content:""; flex:1; height:2px; margin:0 12px 0 4px; border-radius:2px; background:var(--line); }
#stages li::before { content:counter(stage); display:grid; place-items:center; flex:none; width:22px; height:22px; font-size:.86em; border:1px solid var(--line); border-radius:50%; }
#stages li.done::before { content:"✓"; border-color:var(--accent); background:var(--tint); }
#stages li:not(:last-child).done::after { background:var(--accent); }
#stages li.current { font-weight:700; }
#stages li.current::before { border:2px solid var(--accent); }

[role=tablist] { position:sticky; top:0; z-index:2; display:flex; gap:4px; margin:18px 0 0; padding:8px 0; background:var(--vscode-editor-background); }
[role=tab] { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:36px; padding:6px 16px; cursor:pointer; white-space:nowrap; color:var(--muted); background:transparent; border:1px solid transparent; border-radius:999px; transition:background-color .12s ease; }
[role=tab]:hover { color:var(--vscode-foreground); background:var(--vscode-list-hoverBackground); }
[role=tab][aria-selected=true] { color:var(--vscode-foreground); font-weight:600; background:var(--tint); border-color:color-mix(in srgb,var(--accent) 55%,transparent); }
[role=tab][aria-selected=true] .icon { color:var(--accent); }
[role=tabpanel] { animation:rise .18s ease-out; }

.block { margin-top:22px; }
h3 { font-size:14.5px; font-weight:650; }
.note { color:var(--muted); }
.block > ul, .tiles { margin-top:12px; }
.block > .note.locked { display:flex; align-items:center; gap:10px; margin-top:10px; padding:12px 14px; border:1px dashed var(--line); border-radius:12px; }
.block > .note.locked::before { content:""; flex:none; width:8px; height:8px; border-radius:50%; border:2px solid currentColor; }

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
.busy .dot { animation:blink 1.1s ease-in-out infinite; }
.problem { --state:var(--warn); }
.row.problem { border-color:color-mix(in srgb,var(--warn) 55%,var(--line)); }
.off { --state:var(--muted); }

.tiles { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr)); gap:10px; }
.tile { display:flex; align-items:flex-start; gap:12px; min-height:72px; padding:14px; text-align:left; cursor:pointer; color:var(--vscode-foreground); background:var(--card); border:1px solid var(--line); border-radius:12px; transition:transform .12s ease,border-color .12s ease,box-shadow .12s ease; }
.tile:hover:enabled { transform:translateY(-2px); border-color:color-mix(in srgb,var(--accent) 70%,var(--line)); box-shadow:var(--shadow); }
.chip { display:grid; place-items:center; flex:none; width:36px; height:36px; border-radius:10px; color:var(--accent); background:var(--tint); }
.tile .text { display:flex; flex-direction:column; gap:2px; min-width:0; }
.tile .name { font-weight:650; }
.tile .hint { color:var(--muted); font-size:.93em; line-height:1.4; }
.tile[aria-pressed=true] { border-color:var(--accent); background:linear-gradient(var(--tint),var(--tint)),var(--card); }
.tile[aria-pressed=true] .chip { color:var(--vscode-editor-background); background:var(--accent); }
button:disabled { cursor:default; }
.tile:disabled { background:transparent; border-style:dashed; }
.tile:disabled .chip { color:var(--muted); background:transparent; border:1px dashed var(--line); }
.tile:disabled .name { color:var(--vscode-disabledForeground,var(--muted)); font-weight:500; }
.tile.working:disabled { border-style:solid; border-color:var(--accent); }
.tile.working .chip .icon { display:none; }
.tile.working .chip::after { content:""; width:16px; height:16px; border:2px solid var(--accent); border-right-color:transparent; border-radius:50%; animation:spin .8s linear infinite; }
.primary:disabled,.secondary:disabled { opacity:.55; box-shadow:none; }

footer { margin-top:32px; padding-top:14px; border-top:1px solid var(--line); color:var(--muted); font-size:.93em; }
footer.warning { color:var(--warn); }

@keyframes spin { to { transform:rotate(360deg); } }
@keyframes pulse { 0% { box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 70%,transparent); } 100% { box-shadow:0 0 0 7px transparent; } }
@keyframes blink { 50% { opacity:.35; } }
@keyframes rise { from { opacity:0; transform:translateY(4px); } }
@media (max-width:560px) {
  body { padding:0 16px 24px; }
  .spacer { flex-basis:100%; height:0; }
  .hero { flex-direction:column; gap:12px; padding:18px; }
  .medal { width:44px; height:44px; border-radius:12px; }
  .medal .icon { width:22px; height:22px; }
  h2 { font-size:20px; }
  #stages { padding:10px 18px; }
  #stages li:not(:last-child)::after { margin:0 8px 0 0; }
  #stages .label { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  #stages li.current .label { position:static; width:auto; height:auto; clip-path:none; }
  [role=tablist] { gap:0; }
  [role=tab] { flex:1 1 0; min-width:0; flex-direction:column; gap:2px; padding:6px 2px; font-size:.88em; line-height:1.25; white-space:normal; border-radius:12px; }
}
@media (prefers-reduced-motion:reduce) { * { animation:none !important; transition:none !important; } }
`;
