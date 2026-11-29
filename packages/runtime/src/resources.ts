// Host memory and CPU pressure, to suggest lighter settings. Read only.
import { cpus, freemem, totalmem } from "node:os";

export interface ResourceSample {
  totalMb: number;
  freeMb: number;
  /** Busy share of all cores since the previous sample; absent the first time. */
  cpuPercent?: number;
  pressure: "normal" | "high";
}

export interface CpuTimes {
  busy: number;
  total: number;
}

export interface Reading {
  total: number;
  free: number;
  cpu: CpuTimes;
}

const lowMemoryMb = 1536;
const lowMemoryShare = 0.1;
const busyCpuPercent = 90;

function read(): Reading {
  const cpu = cpus().reduce(
    (sum, { times }) => {
      const busy = times.user + times.nice + times.sys + times.irq;
      return { busy: sum.busy + busy, total: sum.total + busy + times.idle };
    },
    { busy: 0, total: 0 },
  );
  return { total: totalmem(), free: freemem(), cpu };
}

export function resourceMonitor(source: () => Reading = read) {
  let previous: CpuTimes | undefined;
  return (): ResourceSample => {
    const { total, free, cpu } = source();
    const elapsed = previous ? cpu.total - previous.total : 0;
    const cpuPercent =
      previous && elapsed > 0
        ? Math.round(((cpu.busy - previous.busy) / elapsed) * 100)
        : undefined;
    previous = cpu;
    const freeMb = Math.round(free / 1048576);
    return {
      totalMb: Math.round(total / 1048576),
      freeMb,
      cpuPercent,
      pressure:
        freeMb < lowMemoryMb ||
        free / total < lowMemoryShare ||
        (cpuPercent ?? 0) >= busyCpuPercent
          ? "high"
          : "normal",
    };
  };
}
