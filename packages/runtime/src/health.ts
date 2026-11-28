import { connect } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import type { HealthSpec } from "../../contracts/src/manifest";
export async function probe(
  spec: HealthSpec,
  signal: AbortSignal,
): Promise<boolean> {
  signal.throwIfAborted();
  if ("all" in spec) {
    const results = await Promise.all(spec.all.map((p) => probe(p, signal)));
    return results.every(Boolean);
  }
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(1500)]);
  if (spec.type === "http") {
    try {
      const response = await fetch(spec.url, {
        signal: bounded,
        redirect: "error",
      });
      await response.body?.cancel();
      bounded.throwIfAborted();
      return response.status === spec.status;
    } catch {
      return false;
    }
  }
  return new Promise((resolve) => {
    const socket = connect({ host: spec.host, port: spec.port });
    const finish = (result: boolean) => {
      bounded.removeEventListener("abort", abort);
      socket.destroy();
      resolve(result);
    };
    const abort = () => finish(false);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    bounded.addEventListener("abort", abort, { once: true });
    if (bounded.aborted) abort();
  });
}
export async function waitHealthy(
  spec: HealthSpec,
  timeout: number,
  signal: AbortSignal,
) {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  let interval = 100;
  while (!bounded.aborted) {
    if (await probe(spec, bounded)) {
      bounded.throwIfAborted();
      return;
    }
    await delay(interval, undefined, { signal: bounded }).catch(
      () => undefined,
    );
    interval = Math.min(interval * 2, 1500);
  }
  signal.throwIfAborted();
  throw new Error("readiness-timeout");
}
