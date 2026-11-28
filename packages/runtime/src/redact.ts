export function redact(input: string): string {
  return input
    .replace(
      /(https?:\/\/|postgres(?:ql)?:\/\/|mysql:\/\/|mongodb(?:\+srv)?:\/\/|redis:\/\/)[^\s/@]+:[^\s/@]+@/gi,
      "$1[REDACTED]@",
    )
    .replace(/\bBearer\s+[^\s]+/gi, "Bearer [REDACTED]")
    .replace(
      /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
      "[REDACTED]",
    )
    .replace(
      /((?:password|passwd|token|secret|api[_-]?key)\s*[:=]\s*)[^\r\n]+/gi,
      "$1[REDACTED]",
    );
}
export class LogBuffer {
  private lines: string[] = [];
  private bytes = 0;
  constructor(private readonly limit = 256 * 1024) {}
  append(raw: string) {
    const line = redact(raw).slice(0, 8192);
    this.lines.push(line);
    this.bytes += Buffer.byteLength(line);
    while (this.bytes > this.limit || this.lines.length > 2000) {
      this.bytes -= Buffer.byteLength(this.lines.shift() ?? "");
    }
  }
  snapshot() {
    return [...this.lines];
  }
}
