import { connect, type Socket } from "node:net";
import { once } from "node:events";
import {
  encodeScroll,
  encodeTouch,
  type ScrollPacket,
  type TouchPacket,
} from "./gesture";
import {
  encodeKeyPress,
  encodeText,
  type KeyPacket,
  type TextPacket,
} from "./navigation-wire";
import { VideoFramer, type VideoEvent } from "./video-framing";

export async function readVideo(
  source: AsyncIterable<Uint8Array>,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
  onHandshake?: () => Promise<void>,
): Promise<void> {
  const framer = new VideoFramer();
  let handshake = false;
  for await (const chunk of source) {
    signal.throwIfAborted();
    if (!chunk.byteLength) continue;
    let bytes = chunk;
    if (!handshake) {
      if (bytes[0] !== 0) throw new Error("scrcpy-invalid-dummy-byte");
      handshake = true;
      bytes = bytes.subarray(1);
      await onHandshake?.();
      signal.throwIfAborted();
    }
    // Limit a batch even if the underlying iterable supplies a large chunk.
    for (let offset = 0; offset < bytes.byteLength; offset += 65536) {
      const events: VideoEvent[] = [];
      framer.push(bytes.subarray(offset, offset + 65536), (event) => {
        events.push(event);
      });
      for (const event of events) {
        signal.throwIfAborted();
        await sink(event);
      }
    }
  }
  signal.throwIfAborted();
  if (!handshake) throw new Error("scrcpy-handshake-missing");
  framer.finish();
}

export type ControlSender = (
  packet: TouchPacket | ScrollPacket | KeyPacket | TextPacket,
) => Promise<void>;

interface SessionHooks {
  onHandshake?: () => void;
  onControl?: (send: ControlSender) => Promise<void>;
}

function sender(socket: Socket, signal: AbortSignal): ControlSender {
  let busy = false;
  return async (packet) => {
    signal.throwIfAborted();
    if (busy || socket.destroyed || !socket.writable)
      throw new Error("scrcpy-control-unavailable");
    const bytes =
      "key" in packet
        ? encodeKeyPress(packet)
        : "text" in packet
          ? encodeText(packet)
          : "scroll" in packet
            ? encodeScroll(packet)
            : encodeTouch(packet);
    busy = true;
    const bounded = AbortSignal.any([signal, AbortSignal.timeout(2000)]);
    try {
      await new Promise<void>((resolve, reject) => {
        const abort = () => {
          socket.destroy();
          reject(bounded.reason);
        };
        bounded.addEventListener("abort", abort, { once: true });
        if (bounded.aborted) {
          bounded.removeEventListener("abort", abort);
          abort();
          return;
        }
        socket.write(bytes, (error) => {
          bounded.removeEventListener("abort", abort);
          if (error) reject(new Error("scrcpy-control-write-failed"));
          else resolve();
        });
      });
      bounded.throwIfAborted();
    } finally {
      busy = false;
    }
  };
}

export async function readLoopbackVideo(
  port: number,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
  hooks: SessionHooks = {},
): Promise<void> {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("scrcpy-invalid-forward-port");
  signal.throwIfAborted();
  const failure = new AbortController();
  const current = AbortSignal.any([signal, failure.signal]);
  const video = connect({ host: "127.0.0.1", port });
  let control: Socket | undefined;
  const abort = () => {
    video.destroy();
    control?.destroy();
  };
  current.addEventListener("abort", abort, { once: true });
  if (current.aborted) abort();
  video.setTimeout(15000, () => {
    video.destroy(new Error("scrcpy-video-idle-timeout"));
  });
  const failControl = () => {
    failure.abort(new Error("scrcpy-control-disconnected"));
  };
  try {
    await readVideo(video, current, sink, async () => {
      hooks.onHandshake?.();
      if (!hooks.onControl) return;
      // scrcpy 5.0.1 accepts video first, sends its dummy byte, then
      // accepts control on the same forward. Never open control first.
      const socket = connect({ host: "127.0.0.1", port });
      control = socket;
      socket.on("error", failControl);
      socket.on("close", failControl);
      // Clipboard and device replies are not part of this input contract.
      socket.on("data", failControl);
      const connecting = AbortSignal.any([current, AbortSignal.timeout(5000)]);
      await once(socket, "connect", { signal: connecting });
      current.throwIfAborted();
      await hooks.onControl(sender(socket, current));
    });
  } finally {
    current.removeEventListener("abort", abort);
    failure.abort(new Error("scrcpy-session-closed"));
    abort();
  }
}
