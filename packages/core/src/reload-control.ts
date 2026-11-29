export interface ReloadMetrics {
  paused: boolean;
  /** Changed files waiting for a resume. */
  held: number;
  reloads: number;
  failures: number;
  lastMs?: number;
  averageMs?: number;
}

interface State {
  paused: boolean;
  held: Set<string>;
  reloads: number;
  failures: number;
  totalMs: number;
  lastMs?: number;
}

const maxHeld = 256;

/**
 * Per service pause and timing for Smart Reload. Changes that arrive while a
 * service is paused are kept and applied once when it resumes.
 */
export class ReloadControl {
  private readonly services = new Map<string, State>();

  constructor(private readonly now: () => number = () => performance.now()) {}

  private of(id: string): State {
    let state = this.services.get(id);
    if (!state)
      this.services.set(
        id,
        (state = {
          paused: false,
          held: new Set(),
          reloads: 0,
          failures: 0,
          totalMs: 0,
        }),
      );
    return state;
  }

  /** Whether a change should be applied now. Otherwise it is held. */
  accept(id: string, path: string): boolean {
    const state = this.of(id);
    if (!state.paused) return true;
    if (state.held.size < maxHeld) state.held.add(path);
    return false;
  }

  pause(id: string) {
    this.of(id).paused = true;
  }

  /** Returns the changes held while paused, for the caller to apply. */
  resume(id: string): string[] {
    const state = this.of(id);
    state.paused = false;
    const held = [...state.held];
    state.held.clear();
    return held;
  }

  /** Measures one reload; `run` returns false when it did not succeed. */
  async measure(id: string, run: () => Promise<boolean>): Promise<number> {
    const state = this.of(id);
    const started = this.now();
    let succeeded = false;
    try {
      succeeded = await run();
    } finally {
      if (!succeeded) state.failures++;
    }
    const elapsed = Math.round(this.now() - started);
    if (succeeded) {
      state.reloads++;
      state.totalMs += elapsed;
      state.lastMs = elapsed;
    }
    return elapsed;
  }

  metrics(id: string): ReloadMetrics {
    const state = this.of(id);
    return {
      paused: state.paused,
      held: state.held.size,
      reloads: state.reloads,
      failures: state.failures,
      lastMs: state.lastMs,
      averageMs: state.reloads
        ? Math.round(state.totalMs / state.reloads)
        : undefined,
    };
  }
}
