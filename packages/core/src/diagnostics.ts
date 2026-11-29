import { redact, redactValues } from "../../runtime/src/redact";
import type { ServicePhase } from "../../contracts/src/events";

const logLines = 200;

export interface DiagnosticService {
  name: string;
  adapter: string;
  phase: ServicePhase;
  ownership: string;
  error?: string;
  logs: readonly string[];
}

export interface DiagnosticInput {
  extensionVersion: string;
  editorVersion: string;
  platform: string;
  arch: string;
  remote: boolean;
  trusted: boolean;
  android: { sdkFound: boolean; jdkFound: boolean };
  profile?: string;
  services: readonly DiagnosticService[];
  /** Service names only; values are never part of a report. */
  storedCredentials: readonly string[];
}

/**
 * Builds a report from an allowlist of fields. `secrets` are exact values that
 * are removed in addition to pattern redaction, which is best effort.
 */
export function buildDiagnostics(
  input: DiagnosticInput,
  secrets: readonly string[],
  now: Date,
): string {
  // Redact the joined text so secrets spanning several lines are caught.
  const clean = (text: string) => redact(redactValues(text, secrets));
  return JSON.stringify(
    {
      schemaVersion: 1,
      generatedAt: now.toISOString(),
      host: {
        extension: input.extensionVersion,
        editor: input.editorVersion,
        platform: input.platform,
        arch: input.arch,
        remote: input.remote,
        trusted: input.trusted,
      },
      android: {
        sdkFound: input.android.sdkFound,
        jdkFound: input.android.jdkFound,
      },
      profile: input.profile ?? null,
      services: input.services.map((service) => ({
        name: service.name,
        adapter: service.adapter,
        phase: service.phase,
        ownership: service.ownership,
        error: service.error ? clean(service.error) : null,
        logs: clean(service.logs.slice(-logLines).join("\n"))
          .split("\n")
          .filter(Boolean),
      })),
      storedCredentials: [...input.storedCredentials],
    },
    null,
    2,
  );
}
