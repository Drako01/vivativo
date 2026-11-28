import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import type { DeviceIdentity } from "../../adapter-android/src/adb";
import {
  DecoderWire,
  parsePreviewReply,
} from "../../device-bridge/src/decoder-wire";
import { runScrcpyVideo } from "../../device-bridge/src/server-session";
import { previewHtml } from "./preview-html";

export async function showLivePreview(
  adb: string,
  identity: DeviceIdentity,
  bytes: Uint8Array,
  controller: AbortController,
): Promise<void> {
  const signal = controller.signal;
  signal.throwIfAborted();
  const panel = vscode.window.createWebviewPanel(
    "vivativo.androidLiveView",
    vscode.l10n.t("Android Live View: {0}", identity.avd),
    vscode.ViewColumn.Beside,
    { enableScripts: true, localResourceRoots: [] },
  );
  let pending: { seq: number; resolve: () => void } | undefined;
  let sequence = 0;
  let decoderFailed = false;
  const wait = (seq: number) => {
    const bounded = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
    bounded.throwIfAborted();
    if (pending) throw new Error("preview-ack-already-pending");
    return new Promise<void>((resolve, reject) => {
      const clear = () => {
        pending = undefined;
        bounded.removeEventListener("abort", abort);
      };
      const abort = () => {
        clear();
        reject(bounded.reason);
      };
      pending = {
        seq,
        resolve: () => {
          clear();
          resolve();
        },
      };
      bounded.addEventListener("abort", abort, { once: true });
      if (bounded.aborted) abort();
    });
  };
  const receive = panel.webview.onDidReceiveMessage((value: unknown) => {
    const message = parsePreviewReply(value);
    if (!message) {
      decoderFailed = true;
      controller.abort();
      return;
    }
    if (message.kind === "error") {
      decoderFailed = true;
      controller.abort();
      return;
    }
    const seq = message.kind === "ack" ? message.seq : 0;
    if (pending?.seq === seq) pending.resolve();
  });
  const disposed = panel.onDidDispose(() => controller.abort());
  const hidden = panel.onDidChangeViewState((event) => {
    if (!event.webviewPanel.visible) controller.abort();
  });
  try {
    const ready = wait(0);
    panel.webview.html = previewHtml(randomBytes(16).toString("hex"), {
      waiting: vscode.l10n.t("Waiting for Android video"),
      live: vscode.l10n.t("Live video — read only"),
      unsupported: vscode.l10n.t("WebCodecs is unavailable"),
      failed: vscode.l10n.t("Android video decoding failed"),
      screen: vscode.l10n.t("Android emulator display"),
    });
    await ready;
    const wire = new DecoderWire();
    await runScrcpyVideo(adb, identity, bytes, signal, async (event) => {
      signal.throwIfAborted();
      const message = wire.accept(event);
      if (!message) return;
      const seq = ++sequence;
      await Promise.all([
        wait(seq),
        panel.webview.postMessage({ ...message, seq }).then((sent) => {
          if (!sent) throw new Error("preview-delivery-failed");
        }),
      ]);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "scrcpy-session-cleanup-unconfirmed"
    )
      throw error;
    if (decoderFailed) throw new Error("preview-decoder-unavailable");
    if (!signal.aborted) throw error;
  } finally {
    controller.abort();
    receive.dispose();
    disposed.dispose();
    hidden.dispose();
    panel.dispose();
  }
}
