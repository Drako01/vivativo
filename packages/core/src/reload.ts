import { minimatch } from "minimatch";
import type { ServiceSpec } from "../../contracts/src/manifest";

export function normalizeReloadPath(path: string): string | undefined {
  const value = path.replaceAll("\\", "/");
  if (
    !value ||
    value.length > 4096 ||
    value.startsWith("/") ||
    /^[A-Za-z]:/.test(value) ||
    value.split("/").some((part) => !part || part === ".." || part === ".")
  )
    return;
  return value;
}

export function changeKind(path: string): "ignore" | "review" | "source" {
  const normalized = normalizeReloadPath(path);
  if (!normalized) return "ignore";
  const parts = normalized.toLowerCase().split("/");
  if (
    parts.some((part) =>
      [
        "node_modules",
        "build",
        "dist",
        "target",
        ".git",
        ".gradle",
        ".next",
        ".cache",
        "coverage",
      ].includes(part),
    )
  )
    return "ignore";
  const name = parts.at(-1)!;
  if (
    /^(?:vivativo\.(?:yaml|json)|\.env(?:\..*)?|.*\.sql|package\.json|(?:pnpm-lock|pnpm-workspace)\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?|go\.(?:mod|sum|work)|composer\.(?:json|lock)|pom\.xml|pyproject\.toml|requirements.*\.txt|(?:docker-)?compose.*\.ya?ml|dockerfile(?:\..*)?|(?:build|settings)\.gradle(?:\.kts)?|gradle\.properties|gradle-wrapper\.(?:jar|properties)|gradle\.lockfile|libs\.versions\.toml|verification-metadata\.xml|local\.properties|gradlew(?:\.bat)?|makefile|start\.sh)$/.test(
      name,
    )
  )
    return "review";
  return "source";
}

export function classify(
  path: string,
  include: string[],
  exclude: string[],
): "ignore" | "review" | "source" {
  const normalized = normalizeReloadPath(path);
  if (!normalized) return "ignore";
  const kind = changeKind(normalized);
  if (kind !== "source") return kind;
  if (exclude.some((g) => minimatch(normalized, g, { dot: true })))
    return "ignore";
  return include.some((g) => minimatch(normalized, g, { dot: true }))
    ? "source"
    : "ignore";
}

export type ReloadImpact = "ignore" | "review" | "hmr" | "restart";

export function serviceImpact(spec: ServiceSpec, path: string): ReloadImpact {
  if (
    !spec.watch ||
    spec.watch.strategy === "none" ||
    spec.adapter === "database" ||
    spec.kind !== "service"
  )
    return "ignore";
  const kind = classify(path, spec.watch.include, spec.watch.exclude);
  if (kind !== "source") return kind;
  if (spec.watch.strategy === "native-hmr") return "hmr";
  if (
    spec.watch.strategy === "restart" &&
    spec.mode === "managed" &&
    spec.adapter !== "android-native" &&
    spec.adapter !== "docker-compose"
  )
    return "restart";
  return "review";
}

export class ReloadCoordinator {
  private readonly pending = new Map<string, Set<string>>();
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;
  private disposed = false;

  constructor(
    private readonly run: (id: string, paths: string[]) => Promise<void>,
    private readonly error: (error: unknown) => void,
    private readonly ms = 500,
  ) {}

  push(id: string, path: string): void {
    if (this.disposed) return;
    const paths = this.pending.get(id) ?? new Set<string>();
    if (
      (!this.pending.has(id) && this.pending.size >= 64) ||
      (!paths.has(path) && paths.size >= 256)
    ) {
      this.dispose();
      this.error(new Error("reload-queue-budget-exceeded"));
      return;
    }
    paths.add(path);
    this.pending.set(id, paths);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.ms);
  }

  private flush(): void {
    if (this.active || this.disposed || !this.pending.size) return;
    const batch = [...this.pending];
    this.pending.clear();
    this.active = (async () => {
      for (const [id, paths] of batch) {
        if (this.disposed) break;
        await this.run(id, [...paths]);
      }
    })()
      .catch((error) => {
        this.dispose();
        this.error(error);
      })
      .finally(() => {
        this.active = undefined;
        this.flush();
      });
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    this.pending.clear();
  }

  async drain(): Promise<void> {
    await this.active;
  }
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
