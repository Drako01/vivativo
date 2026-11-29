import type { Manifest } from "../../contracts/src/manifest";
import { supportsAuthenticatedReadiness } from "../../contracts/src/database";
export function dependencyOrder(manifest: Manifest, profile: string): string[] {
  const selected = manifest.profiles[profile];
  if (!selected) throw new Error("unknown-profile");
  const result: string[] = [];
  const active = new Set<string>(),
    done = new Set<string>();
  const visit = (id: string) => {
    if (active.has(id)) throw new Error("dependency-cycle: " + id);
    if (done.has(id)) return;
    const spec = Object.hasOwn(manifest.services, id)
      ? manifest.services[id]
      : undefined;
    if (!spec) throw new Error("unknown-dependency: " + id);
    active.add(id);
    for (const dep of spec.dependsOn) {
      if (!selected.services.includes(dep.service))
        throw new Error("dependency-outside-profile: " + dep.service);
      const target = manifest.services[dep.service];
      if (dep.condition === "completed" && target?.kind !== "job")
        throw new Error("completed-requires-job");
      if (
        dep.condition === "healthy" &&
        target?.adapter === "database" &&
        !supportsAuthenticatedReadiness(target.databaseEngine)
      )
        throw new Error("database-authenticated-health-not-supported");
      if (dep.condition === "healthy" && !target?.health && !target?.url)
        throw new Error("healthy-requires-probe");
      visit(dep.service);
    }
    active.delete(id);
    done.add(id);
    result.push(id);
  };
  for (const id of selected.services) visit(id);
  return result;
}
