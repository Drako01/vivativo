export type PublishOutcome = "published" | "inactive" | "fatal" | "retry";
export function classify(output: string, exitCode: number): PublishOutcome;
export function publishWithRetry(options: {
  run: () => Promise<{ code: number; output: string }>;
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
  attempts?: number;
  baseDelayMs?: number;
}): Promise<PublishOutcome>;
export function publishEnvironment(
  environment: Record<string, string | undefined>,
): Record<string, string | undefined>;
