import { minimatch } from "minimatch";
export function classify(
  path: string,
  include: string[],
  exclude: string[],
): "ignore" | "review" | "source" {
  const normalized = path.replaceAll("\\", "/");
  if (
    normalized
      .split("/")
      .some((p) =>
        ["node_modules", "build", "dist", ".git", ".gradle", ".next"].includes(
          p,
        ),
      )
  )
    return "ignore";
  if (exclude.some((g) => minimatch(normalized, g, { dot: true })))
    return "ignore";
  if (
    /(^|\/)(vivativo\.(yaml|json)|package\.json|pnpm-lock\.yaml|compose\.ya?ml|.*\.sql|\.env(?:\..*)?)$/.test(
      normalized,
    )
  )
    return "review";
  return include.some((g) => minimatch(normalized, g, { dot: true }))
    ? "source"
    : "ignore";
}
export class Coalescer {
  private pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private disposed = false;
  constructor(
    private readonly run: (paths: string[]) => Promise<void>,
    private readonly error: (e: unknown) => void,
    private readonly ms = 500,
  ) {}
  push(path: string) {
    if (this.disposed) return;
    this.pending.add(path);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.flush();
    }, this.ms);
  }
  private async flush() {
    if (this.running || this.disposed || !this.pending.size) return;
    this.running = true;
    const batch = [...this.pending];
    this.pending.clear();
    try {
      await this.run(batch);
    } catch (e) {
      this.error(e);
    } finally {
      this.running = false;
      if (this.pending.size && !this.disposed) void this.flush();
    }
  }
  dispose() {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.pending.clear();
  }
}
