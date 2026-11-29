export type ProbeOutcome = "ready" | "retry";

/** Reports the attempt result. The judge may throw a fixed failure code. */
export type Settle = (judge: () => ProbeOutcome) => void;

/**
 * Runs one bounded connection attempt. `open` starts it and returns how to
 * close the connection, which happens exactly once. Running out of time means
 * "retry"; cancelling the caller's signal rejects.
 */
export function probeAttempt(
  signal: AbortSignal,
  timeoutMs: number,
  open: (settle: Settle) => () => void,
): Promise<ProbeOutcome> {
  signal.throwIfAborted();
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      bounded.removeEventListener("abort", abort);
      close();
      outcome();
    };
    const settle: Settle = (judge) => {
      try {
        const result = judge();
        finish(() => resolve(result));
      } catch (error) {
        finish(() => reject(error));
      }
    };
    const abort = () =>
      signal.aborted
        ? finish(() => reject(signal.reason))
        : settle(() => "retry");
    const close = open(settle);
    bounded.addEventListener("abort", abort, { once: true });
    if (bounded.aborted) abort();
  });
}
