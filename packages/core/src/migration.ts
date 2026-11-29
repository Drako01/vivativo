import type { Manifest } from "../../contracts/src/manifest";
import { credentialBinding } from "../../contracts/src/credential";

/** Declared database endpoints a service depends on, directly or indirectly. */
export function databaseTargets(manifest: Manifest, service: string): string[] {
  const seen = new Set<string>([service]);
  const queue = [service];
  const targets: string[] = [];
  for (const id of queue)
    for (const { service: next } of manifest.services[id]?.dependsOn ?? []) {
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
      const binding = credentialBinding(manifest.services[next]!);
      if (binding)
        targets.push(
          `${next} (${binding.engine} ${binding.host}:${binding.port})`,
        );
    }
  return targets.sort();
}
