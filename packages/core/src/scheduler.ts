/**
 * Runs each node once all its dependencies have settled, with at most `limit`
 * running at a time. `order` must be topological. `run` records its own
 * failures; a rejection stops new nodes and is rethrown after running ones end.
 */
export async function schedule(
  order: readonly string[],
  dependencies: (id: string) => readonly string[],
  limit: number,
  run: (id: string) => Promise<void>,
): Promise<void> {
  const waiting = new Set(order);
  const settled = new Set<string>();
  const running = new Set<Promise<void>>();
  let failure: { error: unknown } | undefined;
  while (waiting.size || running.size) {
    for (const id of waiting) {
      if (failure || running.size >= limit) break;
      if (!dependencies(id).every((item) => settled.has(item))) continue;
      waiting.delete(id);
      const task: Promise<void> = run(id)
        .then(
          () => void settled.add(id),
          (error: unknown) => {
            failure ??= { error };
          },
        )
        .finally(() => void running.delete(task));
      running.add(task);
    }
    if (!running.size) {
      if (failure) throw failure.error;
      throw new Error("scheduler-order-invalid");
    }
    await Promise.race(running);
  }
  if (failure) throw failure.error;
}

/** Runs tasks one at a time in call order, regardless of earlier failures. */
export function serialQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };
}
