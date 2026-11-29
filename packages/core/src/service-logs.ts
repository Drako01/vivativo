import { lineSplitter } from "../../runtime/src/lines";
import { redact } from "../../runtime/src/redact";

export interface LogEntry {
  /** Order across all services of the session. */
  sequence: number;
  time: number;
  service: string;
  /** Increases every time the service is launched again. */
  attempt: number;
  line: string;
}

export function formatEntry(entry: LogEntry): string {
  return `${new Date(entry.time).toISOString()} #${entry.sequence} [${entry.service}:${entry.attempt}] ${entry.line}`;
}

export interface LogLimits {
  lines: number;
  bytes: number;
}

interface ServiceLog {
  entries: LogEntry[];
  bytes: number;
  attempt: number;
  splitter: ReturnType<typeof lineSplitter>;
}

/**
 * Correlated, redacted logs of a session. Each service keeps its own bounded
 * history, so a noisy service cannot push out the lines of a quiet one.
 */
export class ServiceLogs {
  private readonly services = new Map<string, ServiceLog>();
  private sequence = 0;

  constructor(
    private readonly emit: (entry: LogEntry) => void = () => {},
    private readonly limits: LogLimits = { lines: 2000, bytes: 256 * 1024 },
    private readonly now: () => number = Date.now,
  ) {}

  private of(service: string): ServiceLog {
    let log = this.services.get(service);
    if (!log) {
      const created: ServiceLog = {
        entries: [],
        bytes: 0,
        attempt: 0,
        splitter: lineSplitter((line) => this.add(service, created, line)),
      };
      this.services.set(service, (log = created));
    }
    return log;
  }

  private add(service: string, log: ServiceLog, raw: string) {
    const entry: LogEntry = {
      sequence: ++this.sequence,
      time: this.now(),
      service,
      attempt: log.attempt,
      line: redact(raw),
    };
    log.entries.push(entry);
    log.bytes += Buffer.byteLength(entry.line);
    while (
      log.bytes > this.limits.bytes ||
      log.entries.length > this.limits.lines
    )
      log.bytes -= Buffer.byteLength(log.entries.shift()?.line ?? "");
    this.emit(entry);
  }

  /** Output as it arrives; it may hold several lines or part of one. */
  write(service: string, chunk: string) {
    this.of(service).splitter.push(chunk);
  }

  /** A complete message from Vivativo about the service. */
  note(service: string, message: string) {
    this.flush(service);
    this.add(service, this.of(service), message);
  }

  flush(service: string) {
    this.of(service).splitter.flush();
  }

  startAttempt(service: string) {
    this.flush(service);
    this.of(service).attempt++;
  }

  /** One service, or all of them in the order the lines arrived. */
  entries(service?: string): LogEntry[] {
    const selected = service
      ? (this.services.get(service)?.entries ?? [])
      : [...this.services.values()].flatMap((log) => log.entries);
    return [...selected].sort((a, b) => a.sequence - b.sequence);
  }
}
