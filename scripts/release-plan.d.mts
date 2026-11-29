export function releasePlan(run: {
  event: string | undefined;
  version: string;
  previous: string;
  requested?: string;
}): { publish: boolean; version: string | undefined };
