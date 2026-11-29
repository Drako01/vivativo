import { ACCENTED_TEXT } from "../../device-bridge/src/navigation-wire";
import { BRAND_MARK, STAGE_STYLE } from "./webview-theme";

export interface PreviewLabels {
  waiting: string;
  live: string;
  unsupported: string;
  failed: string;
  screen: string;
  interactive?: boolean;
  back?: string;
  home?: string;
  overview?: string;
  enter?: string;
  delete?: string;
  keyboardHint?: string;
  renderedFps?: string;
}

const client = String.raw`
const vscode = acquireVsCodeApi();
const canvas = document.getElementById("screen");
const status = document.getElementById("status");
const ctx = canvas.getContext("2d");
let decoder, generation = 0, busy = false, failed = false;
let rendered = false, pointer, lastMove = 0;
let wheelX = 0, wheelY = 0, lastWheel = 0;
let frameCount = 0, sampledAt = performance.now();
const fps = document.getElementById("fps");
const fpsTimer = setInterval(() => {
  const now = performance.now();
  const elapsed = now - sampledAt;
  if (elapsed > 0 && labels.renderedFps) {
    fps.textContent = labels.renderedFps + ": " + (frameCount * 1000 / elapsed).toFixed(1);
  }
  frameCount = 0;
  sampledAt = now;
}, 1000);
window.addEventListener("pagehide", () => clearInterval(fpsTimer), {once:true});
function cancelTouch() {
  if (pointer === undefined) return;
  const id = pointer;
  pointer = undefined;
  if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  vscode.postMessage({kind:"cancelTouch"});
}
function touch(event, action) {
  const rect = canvas.getBoundingClientRect();
  vscode.postMessage({
    kind:"touch",action,generation,
    x:event.clientX-rect.left,y:event.clientY-rect.top,
    width:rect.width,height:rect.height
  });
}
const navigation = document.getElementById("navigation");
const navButtons = [];
function sendKey(key) {
  if (!rendered || failed || !document.hasFocus()) return;
  cancelTouch();
  vscode.postMessage({kind:"key",key});
}
function updateNavigation() {
  for (const button of navButtons) button.disabled = !rendered || failed;
}
if (labels.interactive) {
  navigation.hidden = false;
  canvas.tabIndex = 0;
  canvas.setAttribute("aria-describedby","keyboardHint");
  document.getElementById("keyboardHint").textContent = labels.keyboardHint;
  for (const key of ["back","home","overview","enter","delete"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary";
    button.textContent = labels[key];
    button.disabled = true;
    button.addEventListener("click", () => sendKey(key));
    navButtons.push(button);
    navigation.append(button);
  }
  canvas.addEventListener("keydown", event => {
    // AltGr reports Ctrl+Alt; Latin American layouts need it for "@" and others.
    const altGraph = event.getModifierState("AltGraph");
    if (event.repeat || event.metaKey ||
        ((event.altKey || event.ctrlKey) && !altGraph) ||
        event.isComposing || !rendered || failed || !document.hasFocus()) return;
    const key = ({
      Escape:"back", Enter:"enter", Backspace:"delete", Delete:"forwardDelete",
      ArrowLeft:"left", ArrowRight:"right", ArrowUp:"up", ArrowDown:"down"
    })[event.key];
    if (typeof key === "string" && !event.shiftKey) {
      event.preventDefault();
      sendKey(key);
    } else if (event.key.length === 1 &&
        (/^[ -~]$/.test(event.key) || accented.includes(event.key))) {
      event.preventDefault();
      cancelTouch();
      vscode.postMessage({kind:"text",text:event.key});
    }
  });
  canvas.addEventListener("wheel", event => {
    event.preventDefault();
    if (!rendered || failed || pointer !== undefined) return;
    // Chromium reports about 100 pixels, or 3 lines, per wheel notch.
    const unit = event.deltaMode === 1 ? 3 : 100;
    wheelX += event.deltaX / unit;
    wheelY -= event.deltaY / unit;
    const now = performance.now();
    if (now-lastWheel < 50) return;
    lastWheel = now;
    const limit = value => Math.max(-4, Math.min(4, value));
    const rect = canvas.getBoundingClientRect();
    vscode.postMessage({
      kind:"scroll",generation,dx:limit(wheelX),dy:limit(wheelY),
      x:event.clientX-rect.left,y:event.clientY-rect.top,
      width:rect.width,height:rect.height
    });
    wheelX = wheelY = 0;
  }, {passive:false});
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", event => {
    if (!rendered || failed || pointer !== undefined ||
        event.button !== 0 || !event.isPrimary) return;
    canvas.focus();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    event.preventDefault();
    touch(event,"down");
  });
  canvas.addEventListener("pointermove", event => {
    if (pointer !== event.pointerId) return;
    const now = performance.now();
    if (now-lastMove < 34) return;
    lastMove = now;
    touch(event,"move");
  });
  canvas.addEventListener("pointerup", event => {
    if (pointer !== event.pointerId) return;
    touch(event,"up");
    const id = pointer;
    pointer = undefined;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  });
  canvas.addEventListener("pointercancel",cancelTouch);
  canvas.addEventListener("lostpointercapture",cancelTouch);
  window.addEventListener("blur",cancelTouch);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelTouch();
  });
  new ResizeObserver(cancelTouch).observe(canvas);
}
function fail(message) {
  if (failed) return;
  failed = true;
  clearInterval(fpsTimer);
  fps.textContent = "";
  updateNavigation();
  cancelTouch();
  status.textContent = message;
  status.className = "pill problem";
  try { decoder?.close(); } catch {}
  vscode.postMessage({kind:"error"});
}
if (!ctx || typeof VideoDecoder !== "function" ||
    typeof EncodedVideoChunk !== "function") {
  fail(labels.unsupported);
} else {
  window.addEventListener("message", async ({data:m}) => {
    if (failed) return;
    if (!m || typeof m !== "object" || busy ||
        !Number.isSafeInteger(m.seq) || m.seq < 1) {
      fail(labels.failed); return;
    }
    busy = true;
    try {
      if (m.kind === "session") {
        if (!Number.isSafeInteger(m.generation) || m.generation <= generation ||
            !Number.isInteger(m.width) || !Number.isInteger(m.height) ||
            m.width < 1 || m.height < 1 ||
            m.width > 4096 || m.height > 4096 ||
            m.width * m.height > 4194304) throw Error();
        decoder?.close();
        decoder = undefined;
        cancelTouch();
        rendered = false;
        updateNavigation();
        generation = m.generation;
        canvas.width = m.width;
        canvas.height = m.height;
        status.textContent = labels.waiting;
        status.className = "pill busy";
      } else if (m.kind === "frame") {
        if (m.generation !== generation ||
            typeof m.codec !== "string" || !/^avc1\.[a-f0-9]{6}$/.test(m.codec) ||
            typeof m.data !== "string" || m.data.length > 6000000 ||
            !Number.isSafeInteger(m.timestamp) ||
            typeof m.keyFrame !== "boolean" || typeof m.reset !== "boolean")
          throw Error();
        if (!decoder || m.reset) {
          if (!m.keyFrame) throw Error();
          decoder?.close();
          const config = {codec:m.codec,optimizeForLatency:true};
          const supported = await VideoDecoder.isConfigSupported(config);
          if (!supported.supported) throw Error();
          const currentGeneration = generation;
          const next = new VideoDecoder({
            output(frame) {
              try {
                if (!failed && decoder === next && generation === currentGeneration) {
                  ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
                  rendered = true;
                  frameCount++;
                  updateNavigation();
                  status.textContent = labels.live;
                  status.className = "pill ready";
                }
              } catch { fail(labels.failed); }
              finally { frame.close(); }
            },
            error() { fail(labels.failed); }
          });
          decoder = next;
          decoder.configure(config);
        }
        const bytes = Uint8Array.from(atob(m.data), c => c.charCodeAt(0));
        decoder.decode(new EncodedVideoChunk({
          type:m.keyFrame?"key":"delta", timestamp:m.timestamp, data:bytes
        }));
        const deadline = performance.now() + 2000;
        while (!failed && decoder.decodeQueueSize > 3) {
          if (performance.now() > deadline) throw Error();
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      } else { throw Error(); }
      if (!failed) vscode.postMessage({kind:"ack",seq:m.seq});
    } catch { fail(labels.failed); }
    finally { busy = false; }
  });
  vscode.postMessage({kind:"ready"});
}
`;

const template = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-__NONCE__'; style-src 'nonce-__NONCE__';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="__NONCE__">__STYLE__
#status.pill { white-space:normal; }
#fps { color:var(--muted); font-size:.93em; }
#navigation:not([hidden]) { display:flex; flex-wrap:wrap; gap:8px; padding:10px 16px 0; }
main { flex:1; min-height:0; max-width:none; width:100%; display:flex; justify-content:center; align-items:center; padding:12px 16px 16px; }
/* No padding or border: pointer positions are measured on the canvas box. */
canvas { width:100%; height:100%; object-fit:contain; }
canvas:focus-visible { outline-offset:-2px; }
</style>
</head>
<body><header class="bar">__MARK__<p id="status" class="pill busy" role="status"></p><span class="grow"></span><p id="fps"></p></header><div id="navigation" hidden></div><p class="hint" id="keyboardHint"></p><main><canvas id="screen"></canvas></main>
<script nonce="__NONCE__">
const labels = __LABELS__;
const accented = __ACCENTED__;
document.getElementById("status").textContent = labels.waiting;
document.getElementById("screen").setAttribute("aria-label", labels.screen);
__CLIENT__
</script></body></html>`;

export function previewHtml(nonce: string, labels: PreviewLabels): string {
  if (!/^[a-f0-9]{32}$/.test(nonce)) throw new Error("preview-nonce-invalid");
  const safe = JSON.stringify(labels).replace(/</g, "\\u003c");
  return template
    .replaceAll("__NONCE__", nonce)
    .replace("__STYLE__", () => STAGE_STYLE)
    .replace("__MARK__", () => BRAND_MARK)
    .replace("__CLIENT__", () => client)
    .replace("__ACCENTED__", () => JSON.stringify(ACCENTED_TEXT))
    .replace("__LABELS__", () => safe);
}
