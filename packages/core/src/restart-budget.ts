import type { ServiceSpec } from "../../contracts/src/manifest";

/** A process that stayed up this long earns its retries back. */
export const stableRunMs = 60000;
const maxDelayMs = 60000;

export type RestartPolicy = NonNullable<ServiceSpec["restart"]>;

/** Bounded exponential backoff for one service. */
export class RestartBudget {
  private attempts = 0;
  private startedAt = 0;

  constructor(
    private readonly policy: RestartPolicy,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records that the service became ready. */
  ready(): void {
    this.startedAt = this.now();
  }

  /** Delay before the next attempt, or undefined when retries are spent. */
  next(): number | undefined {
    if (this.startedAt && this.now() - this.startedAt >= stableRunMs)
      this.attempts = 0;
    this.startedAt = 0;
    if (this.attempts >= this.policy.maxRetries) return;
    return Math.min(this.policy.backoffMs * 2 ** this.attempts++, maxDelayMs);
  }

  reset(): void {
    this.attempts = 0;
    this.startedAt = 0;
  }
}
