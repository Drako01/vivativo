// Opens a stream to a socket inside the emulator through the ADB server's own
// protocol. Unlike `adb forward`, no new listening port is created: reaching
// the stream requires the ADB server, which already grants full device access.
import { connect, type Socket } from "node:net";

export interface AdbServer {
  host: "127.0.0.1";
  port: number;
}

export function adbServer(env: NodeJS.ProcessEnv = process.env): AdbServer {
  if (env.ADB_SERVER_SOCKET || env.ANDROID_ADB_SERVER_ADDRESS)
    throw new Error("scrcpy-custom-adb-server-not-supported");
  const value = env.ANDROID_ADB_SERVER_PORT ?? "5037";
  const port = Number(value);
  if (!/^\d{1,5}$/.test(value) || port < 1 || port > 65535)
    throw new Error("scrcpy-custom-adb-server-not-supported");
  return { host: "127.0.0.1", port };
}

/** A smart socket request: four hex digits of length, then the service. */
export function adbRequest(service: string): Buffer {
  const body = Buffer.from(service, "utf8");
  if (!body.length || body.length > 1024)
    throw new Error("scrcpy-adb-protocol");
  return Buffer.concat([
    Buffer.from(body.length.toString(16).padStart(4, "0")),
    body,
  ]);
}

/** Reads exactly `size` bytes and leaves anything after them in the stream. */
function readExactly(
  socket: Socket,
  size: number,
  signal: AbortSignal,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const finish = (error?: unknown, bytes?: Buffer) => {
      socket.off("readable", read);
      socket.off("end", closed);
      socket.off("close", closed);
      socket.off("error", closed);
      signal.removeEventListener("abort", aborted);
      if (bytes) resolve(bytes);
      else reject(error);
    };
    const read = () => {
      const bytes = socket.read(size) as Buffer | null;
      if (!bytes) return;
      if (bytes.length < size) finish(new Error("scrcpy-socket-not-ready"));
      else finish(undefined, bytes);
    };
    const closed = () => finish(new Error("scrcpy-socket-not-ready"));
    const aborted = () => finish(signal.reason);
    signal.addEventListener("abort", aborted, { once: true });
    socket.on("readable", read);
    socket.once("end", closed);
    socket.once("close", closed);
    socket.once("error", closed);
    if (signal.aborted) aborted();
    else read();
  });
}

async function request(socket: Socket, service: string, signal: AbortSignal) {
  socket.write(adbRequest(service));
  const status = (await readExactly(socket, 4, signal)).toString("ascii");
  if (status === "OKAY") return;
  // FAIL is how the server says the device socket is not listening yet.
  if (status === "FAIL") throw new Error("scrcpy-socket-not-ready");
  throw new Error("scrcpy-adb-protocol");
}

export async function openDeviceSocket(
  serial: string,
  abstractName: string,
  signal: AbortSignal,
  server: AdbServer = adbServer(),
): Promise<Socket> {
  if (!/^emulator-\d{4,5}$/.test(serial))
    throw new Error("scrcpy-emulator-required");
  if (!/^[A-Za-z0-9_]{1,100}$/.test(abstractName))
    throw new Error("scrcpy-invalid-session");
  signal.throwIfAborted();
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  const socket = connect(server);
  // Errors after the handshake are handled by whoever reads the stream.
  socket.on("error", () => {});
  try {
    await new Promise<void>((resolve, reject) => {
      const aborted = () => reject(bounded.reason);
      bounded.addEventListener("abort", aborted, { once: true });
      socket.once("connect", () => {
        bounded.removeEventListener("abort", aborted);
        resolve();
      });
      socket.once("error", () => reject(new Error("scrcpy-socket-not-ready")));
      if (bounded.aborted) aborted();
    });
    await request(socket, "host:transport:" + serial, bounded);
    await request(socket, "localabstract:" + abstractName, bounded);
    return socket;
  } catch (error) {
    socket.destroy();
    signal.throwIfAborted();
    throw error;
  }
}
