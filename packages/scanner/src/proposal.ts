import { basename, dirname } from "node:path";
import { stringify } from "yaml";
import type { Detection } from "../../contracts/src/adapter";
import { parseManifest } from "../../contracts/src/manifest";

const maxServices = 64;
const folder = (path: string) => dirname(path).replaceAll("\\", "/");

function developmentScript(detection: Detection) {
  if (
    !detection.packageManager ||
    !detection.scripts?.includes("dev") ||
    !["nextjs", "react", "node"].includes(detection.kind)
  )
    return;
  return {
    adapter: detection.kind === "nextjs" ? "nextjs" : "node",
    cwd: folder(detection.path),
    exec: { file: detection.packageManager, args: ["run", "dev"] },
    watch: {
      strategy: detection.kind === "node" ? "manual-review" : "native-hmr",
    },
  };
}

/** The Compose service, plus a readiness attachment when its port is known. */
function composeDatabase(detection: Detection, id: string) {
  if (detection.databaseSource !== "compose" || !detection.databaseService)
    return [];
  const container = `${id}-container`;
  const services: [string, object][] = [
    [
      container,
      {
        adapter: "docker-compose",
        cwd: folder(detection.path),
        compose: {
          file: basename(detection.path),
          service: detection.databaseService,
        },
      },
    ],
  ];
  if (detection.databasePort && detection.databaseEngine !== "sqlite")
    services.push([
      id,
      {
        adapter: "database",
        databaseEngine: detection.databaseEngine,
        mode: "attach",
        dependsOn: [{ service: container, condition: "started" }],
        health: { type: "tcp", port: detection.databasePort },
      },
    ]);
  return services;
}

export function proposeManifest(name: string, detections: Detection[]): string {
  const services: Record<string, unknown> = {};
  const room = (count: number) =>
    Object.keys(services).length + count <= maxServices;
  let databases = 0;
  for (const detection of detections) {
    const entries = composeDatabase(detection, `db-${databases + 1}`);
    if (!entries.length || !room(entries.length)) continue;
    databases++;
    Object.assign(services, Object.fromEntries(entries));
  }
  let scripts = 0;
  for (const detection of detections) {
    const service = developmentScript(detection);
    if (service && room(1)) services[`service-${++scripts}`] = service;
  }
  const ids = Object.keys(services);
  if (!ids.length) throw new Error("no-unambiguous-development-scripts");
  const source = stringify({
    version: 1,
    workspace: { name: name.slice(0, 128), defaultProfile: "dev" },
    profiles: { dev: { services: ids } },
    services,
  });
  parseManifest(source);
  return source;
}
