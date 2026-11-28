import { setTimeout as delay } from "node:timers/promises";

export function resumedPackages(output: string): string[] {
  const packages = new Set<string>();
  for (const line of output.split(/\r?\n/)) {
    const match =
      /^\s*(?:topResumedActivity|mResumedActivity|ResumedActivity)\s*[:=]\s*ActivityRecord\{[^}]*?\bu\d+\s+([A-Za-z0-9_.]+)\/[A-Za-z0-9_.$]+\b/.exec(
        line,
      );
    if (match?.[1]) packages.add(match[1]);
  }
  return [...packages];
}

export async function waitForeground(
  applicationId: string,
  query: (signal: AbortSignal) => Promise<string>,
  timeoutMs: number,
  signal: AbortSignal,
): Promise<void> {
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
  while (!bounded.aborted) {
    try {
      const output = await query(bounded);
      bounded.throwIfAborted();
      if (resumedPackages(output).includes(applicationId)) return;
    } catch (error) {
      if (!bounded.aborted) throw error;
    }
    await delay(250, undefined, { signal: bounded }).catch(() => undefined);
  }
  signal.throwIfAborted();
  throw new Error("android-foreground-timeout");
}
