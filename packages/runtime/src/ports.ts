import { connect } from "node:net";
import type { HealthSpec } from "../../contracts/src/manifest";

export interface Endpoint {
  host: string;
  port: number;
}

export function endpoints(health: HealthSpec): Endpoint[] {
  if ("all" in health) return health.all.flatMap(endpoints);
  if (health.type === "command") return [];
  if (health.type === "tcp") return [{ host: health.host, port: health.port }];
  const url = new URL(health.url);
  const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
  const hosts =
    url.hostname === "localhost"
      ? ["127.0.0.1", "::1"]
      : [url.hostname.replace(/^\[|\]$/g, "")];
  return hosts.map((host) => ({ host, port }));
}

export async function occupied(
  endpoint: Endpoint,
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const socket = connect(endpoint);
    const cleanup = () => {
      signal.removeEventListener("abort", abort);
      socket.destroy();
    };
    const abort = () => {
      cleanup();
      reject(signal.reason);
    };
    socket.setTimeout(1000);
    socket.once("connect", () => {
      cleanup();
      resolve(true);
    });
    socket.once("timeout", () => {
      cleanup();
      reject(new Error("port-inspection-timeout"));
    });
    socket.once("error", (error: NodeJS.ErrnoException) => {
      cleanup();
      if (error.code === "ECONNREFUSED" || error.code === "EAFNOSUPPORT")
        resolve(false);
      else reject(new Error("port-inspection-failed"));
    });
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

export async function assertPortsAvailable(
  health: HealthSpec,
  signal: AbortSignal,
): Promise<void> {
  for (const endpoint of endpoints(health)) {
    if (await occupied(endpoint, signal))
      throw new Error("port-conflict: " + endpoint.host + ":" + endpoint.port);
  }
}
