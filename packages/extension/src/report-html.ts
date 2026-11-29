import { BRAND_MARK, THEME_STYLE } from "./webview-theme";
import type { ServiceStatus } from "./control-panel-model";

export interface ReportItem {
  title: string;
  status?: ServiceStatus;
  /** A short state, such as "found" or "needs attention". */
  badge?: string;
  lines?: string[];
  /** What to do about a problem. */
  advice?: string;
  facts?: [string, string][];
  /** Text shown exactly as it will be used, such as a command. */
  code?: [string, string][];
  /** Everything else, folded but never left out. */
  more?: { summary: string; text: string };
}

export interface ReportSection {
  title?: string;
  note?: string;
  /** Said when there are no items. */
  empty?: string;
  items: ReportItem[];
}

export interface Report {
  eyebrow: string;
  title: string;
  summary: string;
  sections: ReportSection[];
}

export const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const style = `${THEME_STYLE}
main { padding-top:20px; }
.head { display:flex; gap:14px; align-items:flex-start; }
.eyebrow { color:var(--muted); font-size:.82em; font-weight:600; text-transform:uppercase; letter-spacing:.08em; }
h1 { margin:2px 0 4px; font-size:23px; font-weight:650; letter-spacing:-.015em; line-height:1.25; }
.summary,.note { color:var(--muted); }
section { margin-top:26px; }
h2 { margin:0; font-size:15px; font-weight:650; }
section > ul { margin-top:10px; }
.row { align-items:flex-start; }
.row .dot { margin-top:6px; }
.advice { display:block; margin-top:6px; }
dl { display:grid; grid-template-columns:minmax(0,max-content) minmax(0,1fr); gap:2px 14px; margin:8px 0 0; }
dt { color:var(--muted); }
dd { margin:0; }
.label { display:block; margin-top:10px; color:var(--muted); font-size:.9em; }
pre { margin:4px 0 0; padding:10px 12px; white-space:pre-wrap; overflow-wrap:anywhere; font-family:var(--vscode-editor-font-family,monospace); background:var(--vscode-textCodeBlock-background,rgba(128,128,128,.12)); border:1px solid var(--line); border-radius:8px; }
details { margin-top:10px; }
summary { cursor:pointer; color:var(--vscode-textLink-foreground); }
@media (max-width:480px) { dl { grid-template-columns:minmax(0,1fr); } dd { margin-bottom:6px; } }
`;

const span = (className: string, text: string) =>
  `<span class="${className}">${escapeHtml(text)}</span>`;
const block = (text: string) => `<pre><code>${escapeHtml(text)}</code></pre>`;

function itemHtml(item: ReportItem): string {
  const body = [
    `<strong>${escapeHtml(item.title)}</strong>`,
    ...(item.lines ?? []).map((line) => span("detail", line)),
    item.advice ? span("advice", item.advice) : "",
    item.facts?.length
      ? `<dl>${item.facts.map(([name, value]) => `<dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd>`).join("")}</dl>`
      : "",
    ...(item.code ?? []).map(
      ([label, text]) => span("label", label) + block(text),
    ),
    item.more
      ? `<details><summary>${escapeHtml(item.more.summary)}</summary>${block(item.more.text)}</details>`
      : "",
  ].join("");
  return `<li class="row ${item.status ?? ""}">${item.status ? '<span class="dot" aria-hidden="true"></span>' : ""}<div class="text">${body}</div>${item.badge ? span("pill", item.badge) : ""}</li>`;
}

function sectionHtml(section: ReportSection): string {
  const items = section.items.length
    ? section.items.map(itemHtml).join("")
    : section.empty
      ? `<li class="row empty">${escapeHtml(section.empty)}</li>`
      : "";
  return `<section>${section.title ? `<h2>${escapeHtml(section.title)}</h2>` : ""}${section.note ? `<p class="note">${escapeHtml(section.note)}</p>` : ""}<ul>${items}</ul></section>`;
}

/** A result the person reads. It has no script and loads nothing. */
export function reportHtml(
  nonce: string,
  report: Report,
  language = "en",
): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("report-nonce-invalid");
  return `<!doctype html>
<html lang="${escapeHtml(language)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${style}</style></head>
<body><main><header class="head">${BRAND_MARK}<div><p class="eyebrow">${escapeHtml(report.eyebrow)}</p><h1>${escapeHtml(report.title)}</h1><p class="summary">${escapeHtml(report.summary)}</p></div></header>
${report.sections.map(sectionHtml).join("\n")}
</main></body></html>`;
}
