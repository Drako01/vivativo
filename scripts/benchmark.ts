// Measures the paths that run often or on large inputs and fails when one
// exceeds its budget. Budgets are generous to stay stable on shared runners.
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseManifest } from "../packages/contracts/src/manifest";
import { dependencyOrder } from "../packages/core/src/dag";
import { ServiceLogs } from "../packages/core/src/service-logs";
import { VideoFramer } from "../packages/device-bridge/src/video-framing";
import { scan } from "../packages/scanner/src/scan";

interface Result {
  name: string;
  value: number;
  budget: number;
  unit: string;
}
const results: Result[] = [];

async function timed(name: string, budget: number, run: () => unknown) {
  const started = performance.now();
  await run();
  results.push({
    name,
    value: Math.round(performance.now() - started),
    budget,
    unit: "ms",
  });
}

async function main() {
  const bundle = await stat("packages/extension/dist/extension.js");
  results.push({
    name: "extension bundle",
    value: Math.round(bundle.size / 1024),
    budget: 9 * 1024,
    unit: "KiB",
  });

  const services = Object.fromEntries(
    Array.from({ length: 64 }, (_, index) => [
      "s" + index,
      {
        adapter: "command",
        exec: { file: "node" },
        dependsOn: index
          ? [{ service: "s" + (index - 1), condition: "started" }]
          : [],
      },
    ]),
  );
  const source = JSON.stringify({
    version: 1,
    workspace: { name: "bench", defaultProfile: "dev" },
    profiles: { dev: { services: Object.keys(services) } },
    services,
  });
  await timed("parse and order 64 services, 100 times", 3000, () => {
    for (let i = 0; i < 100; i++) dependencyOrder(parseManifest(source), "dev");
  });

  const root = await mkdtemp(join(tmpdir(), "vivativo-bench-"));
  try {
    for (let folder = 0; folder < 40; folder++) {
      const path = join(root, "module" + folder);
      await mkdir(path);
      await Promise.all(
        Array.from({ length: 80 }, (_, file) =>
          writeFile(join(path, `file${file}.ts`), "export {};"),
        ),
      );
    }
    await timed("scan a workspace beyond the file budget", 8000, () =>
      scan(root),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }

  const chunk = "GET /api/items token=abc123456 200 12ms\n".repeat(100);
  await timed("redact and correlate 50000 log lines", 5000, () => {
    const logs = new ServiceLogs();
    for (let i = 0; i < 500; i++) logs.write("api", chunk);
  });

  const header = (first: number, second: number, third: number) => {
    const bytes = Buffer.alloc(12);
    bytes.writeUInt32BE(first >>> 0, 0);
    bytes.writeUInt32BE(second, 4);
    bytes.writeUInt32BE(third, 8);
    return bytes;
  };
  const packet = Buffer.concat([
    header(0, 1, 32 * 1024),
    Buffer.alloc(32 * 1024),
  ]);
  await timed("frame 64 MiB of video", 5000, () => {
    const framer = new VideoFramer();
    framer.push(
      Buffer.concat([Buffer.from("h264"), header(0x80000000, 720, 1280)]),
      () => {},
    );
    for (let i = 0; i < 2000; i++) framer.push(packet, () => {});
  });

  let failed = false;
  for (const { name, value, budget, unit } of results) {
    const ok = value <= budget;
    failed ||= !ok;
    console.log(
      `${ok ? "ok  " : "OVER"} ${name}: ${value} ${unit} (budget ${budget})`,
    );
  }
  if (failed) process.exit(1);
}

void main();
