import * as vscode from "vscode";
import { randomBytes } from "node:crypto";
import { performance } from "node:perf_hooks";
import {
  measureHost,
  StreamMetrics,
  type HostCost,
  type StreamReport,
} from "../../device-bridge/src/stream-metrics";
import {
  verifyDevice,
  type DeviceIdentity,
} from "../../adapter-android/src/adb";
import {
  parsePreviewInput,
  PreviewInputQueue,
} from "../../device-bridge/src/preview-input";
import type { ControlSender } from "../../device-bridge/src/video-reader";
import type {
  KeyPacket,
  TextPacket,
} from "../../device-bridge/src/navigation-wire";
import {
  DecoderWire,
  parsePreviewReply,
} from "../../device-bridge/src/decoder-wire";
import { runScrcpyVideo } from "../../device-bridge/src/server-session";
import type { StreamQuality } from "../../device-bridge/src/session-plan";
import { previewHtml } from "./preview-html";

export async function showLivePreview(
  adb: string,
  identity: DeviceIdentity,
  bytes: Uint8Array,
  controller: AbortController,
  approveInput?: () => void,
  report?: (metrics: StreamReport & HostCost) => void,
  seconds = 120,
  guard: () => void = () => {},
  quality: StreamQuality = "standard",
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
  const metrics = new StreamMetrics(performance.now());
  const hostCost = measureHost();
  let decoderFailed = false;
  let inputFailed = false;
  let sender: ControlSender | undefined;
  const sendKeyboard = async (packet: KeyPacket | TextPacket) => {
    if (!approveInput || !sender || !panel.active || !panel.visible) return;
    approveInput();
    await verifyDevice(adb, identity, signal);
    approveInput();
    signal.throwIfAborted();
    if (panel.active && panel.visible) await sender(packet);
  };
  const queue = new PreviewInputQueue(
    async (packet) => {
      signal.throwIfAborted();
      if (!approveInput || !sender) throw new Error("input-not-authorized");
      approveInput();
      if ("action" in packet && packet.action === "down") {
        await verifyDevice(adb, identity, signal);
        approveInput();
      }
      signal.throwIfAborted();
      await sender(packet);
    },
    () => {
      inputFailed = true;
      controller.abort();
    },
    (key) => sendKeyboard({ key }),
    (text) => sendKeyboard({ text }),
  );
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
    const input = parsePreviewInput(value);
    if (input) {
      if (!approveInput || !sender || signal.aborted) return;
      if (input.kind === "cancelTouch" || !panel.active || !panel.visible)
        queue.cancel();
      else queue.accept(input);
      return;
    }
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
    if (!event.webviewPanel.active) queue.cancel();
    if (!event.webviewPanel.visible) controller.abort();
  });
  try {
    const ready = wait(0);
    panel.webview.html = previewHtml(randomBytes(16).toString("hex"), {
      waiting: vscode.l10n.t("Waiting for Android video"),
      live: approveInput
        ? vscode.l10n.t("Live video — touch enabled")
        : vscode.l10n.t("Live video — read only"),
      interactive: !!approveInput,
      renderedFps: vscode.l10n.t("Rendered frames/s"),
      back: vscode.l10n.t("Back"),
      home: vscode.l10n.t("Home"),
      overview: vscode.l10n.t("Recent apps"),
      enter: vscode.l10n.t("Enter"),
      delete: vscode.l10n.t("Backspace"),
      keyboardHint: vscode.l10n.t(
        "Focus the Android display to type, including Spanish and Portuguese accented letters, or use navigation keys. The mouse wheel scrolls. No paste or IME.",
      ),
      unsupported: vscode.l10n.t("WebCodecs is unavailable"),
      failed: vscode.l10n.t("Android video decoding failed"),
      screen: vscode.l10n.t("Android emulator display"),
    });
    await ready;
    const wire = new DecoderWire();
    await runScrcpyVideo(
      adb,
      identity,
      bytes,
      signal,
      async (event) => {
        signal.throwIfAborted();
        guard();
        metrics.receive(event);
        if (approveInput) {
          approveInput();
          if (event.kind === "session") queue.setFrame(event);
        }
        const message = wire.accept(event);
        if (!message) return;
        const seq = ++sequence;
        const sent = performance.now();
        await Promise.all([
          wait(seq),
          panel.webview.postMessage({ ...message, seq }).then((sent) => {
            if (!sent) throw new Error("preview-delivery-failed");
          }),
        ]);
        if (message.kind === "frame")
          metrics.acknowledge(sent, performance.now());
      },
      approveInput
        ? (send) => {
            sender = send;
          }
        : undefined,
      seconds,
      quality,
    );
    if (!signal.aborted) throw new Error("scrcpy-video-ended");
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "scrcpy-session-cleanup-unconfirmed"
    )
      throw error;
    if (inputFailed) throw new Error("preview-input-failed");
    if (decoderFailed) throw new Error("preview-decoder-unavailable");
    if (!signal.aborted) throw error;
  } finally {
    controller.abort();
    await queue.drain();
    receive.dispose();
    disposed.dispose();
    hidden.dispose();
    panel.dispose();
    report?.({ ...metrics.snapshot(performance.now()), ...hostCost() });
  }
}
