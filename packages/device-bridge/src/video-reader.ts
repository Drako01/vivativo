import { connect } from "node:net";
import { VideoFramer, type VideoEvent } from "./video-framing";

export async function readVideo(
  source: AsyncIterable<Uint8Array>,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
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

export async function readLoopbackVideo(
  port: number,
  signal: AbortSignal,
  sink: (event: VideoEvent) => Promise<void>,
): Promise<void> {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("scrcpy-invalid-forward-port");
  signal.throwIfAborted();
  const socket = connect({ host: "127.0.0.1", port });
  const abort = () => socket.destroy();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  socket.setTimeout(15000, () => {
    socket.destroy(new Error("scrcpy-video-idle-timeout"));
  });
  try {
    await readVideo(socket, signal, sink);
  } finally {
    signal.removeEventListener("abort", abort);
    socket.destroy();
  }
}
