/**
 * Turns arbitrary output chunks into lines. A line without a break is cut at
 * the length limit instead of accumulating.
 */
export function lineSplitter(emit: (line: string) => void, maxLength = 8192) {
  let pending = "";
  const send = (line: string) => {
    const clean = line.replace(/\r$/, "");
    if (clean.trim()) emit(clean.slice(0, maxLength));
  };
  return {
    push(chunk: string) {
      pending += chunk;
      const lines = pending.split("\n");
      pending = lines.pop()!.slice(-maxLength);
      for (const line of lines) send(line);
    },
    /** Emits a final line that never received its break. */
    flush() {
      const rest = pending;
      pending = "";
      send(rest);
    },
  };
}
