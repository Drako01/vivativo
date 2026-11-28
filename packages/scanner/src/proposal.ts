import { dirname } from "node:path";
import { stringify } from "yaml";
import type { Detection } from "../../contracts/src/adapter";
import { parseManifest } from "../../contracts/src/manifest";

export function proposeManifest(name: string, detections: Detection[]): string {
  const services: Record<string, unknown> = {};
  for (const detection of detections) {
    if (!detection.packageManager || !detection.scripts?.includes("dev"))
      continue;
    if (!["nextjs", "react", "node"].includes(detection.kind)) continue;
    const id = "service-" + (Object.keys(services).length + 1);
    services[id] = {
      adapter: detection.kind === "nextjs" ? "nextjs" : "node",
      cwd: dirname(detection.path).replaceAll("\\", "/"),
      exec: { file: detection.packageManager, args: ["run", "dev"] },
      watch: {
        strategy: detection.kind === "node" ? "manual-review" : "native-hmr",
      },
    };
    if (Object.keys(services).length >= 64) break;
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
