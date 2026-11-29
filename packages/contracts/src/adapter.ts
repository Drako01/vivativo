import type { ServiceSpec } from "./manifest";
import type { DatabaseEngine } from "./database";
export interface Detection {
  path: string;
  kind: string;
  confidence: "high" | "medium";
  detail: string;
  packageManager?: "pnpm" | "npm" | "yarn" | "bun";
  scripts?: string[];
  databaseEngine?: DatabaseEngine;
  databaseSource?: "compose" | "dependency" | "sqlite-file";
  databaseService?: string;
  /** Module folder of an Android application, relative to the workspace. */
  androidModule?: string;
  /** Candidate variant names read without running Gradle. */
  androidVariants?: string[];
  /** Literal loopback-reachable port published by Compose. */
  databasePort?: number;
}
export interface RuntimeContext {
  root: string;
  workspaceId: string;
  profileId: string;
  signal: AbortSignal;
  log: (line: string) => void;
}
export interface ExecutionPlan {
  serviceId: string;
  spec: ServiceSpec;
  digest: string;
}
export interface ApprovedPlan extends ExecutionPlan {
  approved: true;
}
export interface ManagedResource {
  id: string;
  ownership: "managed" | "adopted" | "external";
}
export interface RuntimeAdapter {
  readonly id: string;
  readonly apiVersion: 1;
  detect(root: string): Promise<Detection[]>;
  doctor(ctx: RuntimeContext, spec: ServiceSpec): Promise<string[]>;
  plan(ctx: RuntimeContext, spec: ServiceSpec): Promise<ExecutionPlan>;
  start(ctx: RuntimeContext, plan: ApprovedPlan): Promise<ManagedResource>;
  health(ctx: RuntimeContext, resource: ManagedResource): Promise<boolean>;
  reload(
    ctx: RuntimeContext,
    resource: ManagedResource,
    changes: readonly string[],
  ): Promise<void>;
  stop(ctx: RuntimeContext, resource: ManagedResource): Promise<void>;
  dispose(): Promise<void>;
}
