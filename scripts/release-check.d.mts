export function releaseProblems(release: {
  requested: string | undefined;
  manifest: { version: string; private?: boolean };
  changelog: string;
}): string[];
