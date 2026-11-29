const rules: readonly [RegExp, string][] = [
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    "[REDACTED]",
  ],
  // User information in any URL scheme, including password-only forms.
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/@:]*:[^\s/@]+@/gi, "$1[REDACTED]@"],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, "$1 [REDACTED]"],
  [/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED]"],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g, "[REDACTED]"],
  // Labelled values, also when the label is quoted as in JSON.
  [
    /((?:password|passwd|pwd|token|secret|api[_-]?key)["']?\s*[:=]\s*)(?!\[REDACTED\])[^\r\n]+/gi,
    "$1[REDACTED]",
  ],
];

export function redact(input: string): string {
  return rules.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    input,
  );
}

/** Removes exact known secrets. Very short values would erase unrelated text. */
export function redactValues(input: string, values: readonly string[]): string {
  return [...values]
    .filter((value) => value.length >= 4)
    .sort((a, b) => b.length - a.length)
    .reduce((text, value) => text.replaceAll(value, "[REDACTED]"), input);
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
