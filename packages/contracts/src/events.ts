export type ServicePhase =
  | "idle"
  | "detecting"
  | "starting"
  | "waiting-ready"
  | "ready"
  | "reloading"
  | "degraded"
  | "failed"
  | "stopping"
  | "stopped";
export interface ServiceEvent {
  schemaVersion: 1;
  workspaceId: string;
  profileId: string;
  serviceId: string;
  operationId: string;
  sequence: number;
  occurredAt: string;
  phase: ServicePhase;
  messageCode: string;
  details?: Record<string, string | number | boolean>;
}
export type ErrorCode =
  | "config-invalid"
  | "dependency-missing"
  | "permission-denied"
  | "port-conflict"
  | "process-exit"
  | "readiness-timeout"
  | "unsupported-host"
  | "cancelled";
export class RuntimeError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
    this.name = "RuntimeError";
  }
  toJSON() {
    return { code: this.code };
  }
}
