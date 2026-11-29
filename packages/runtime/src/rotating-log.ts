import { appendFile, mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";

export interface Rotation {
  maxBytes: number;
  /** Files kept, including the current one. */
  files: number;
}

/**
 * Appends lines to `vivativo.log` and rotates it by size. Writes are
 * serialized; after a failure it reports once and stops writing.
 */
export class RotatingLog {
  private tail: Promise<void> = Promise.resolve();
  private pending: string[] = [];
  private size?: number;
  private failed = false;

  constructor(
    private readonly folder: string,
    private readonly onError: (error: unknown) => void,
    private readonly rotation: Rotation = { maxBytes: 1024 * 1024, files: 5 },
  ) {}

  private file(index: number) {
    return join(this.folder, index ? `vivativo.${index}.log` : "vivativo.log");
  }

  append(line: string): void {
    if (this.failed) return;
    this.pending.push(line + "\n");
    if (this.pending.length > 1) return;
    this.tail = this.tail.then(() => this.drain());
  }

  private async drain() {
    try {
      while (this.pending.length && !this.failed) {
        if (this.size === undefined) {
          await mkdir(this.folder, { recursive: true });
          this.size = await stat(this.file(0)).then(
            (info) => info.size,
            () => 0,
          );
        }
        const batch: string[] = [];
        let bytes = 0;
        while (
          this.pending.length &&
          this.size + bytes < this.rotation.maxBytes
        ) {
          const next = this.pending.shift()!;
          batch.push(next);
          bytes += Buffer.byteLength(next);
        }
        if (batch.length) {
          await appendFile(this.file(0), batch.join(""), { mode: 0o600 });
          this.size += bytes;
        }
        if (this.size >= this.rotation.maxBytes) await this.rotate();
      }
    } catch (error) {
      this.failed = true;
      this.pending = [];
      this.onError(error);
    }
  }

  private async rotate() {
    await rm(this.file(this.rotation.files - 1), { force: true });
    for (let index = this.rotation.files - 2; index >= 0; index--)
      await rename(this.file(index), this.file(index + 1)).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== "ENOENT") throw error;
        },
      );
    this.size = 0;
  }

  async settle(): Promise<void> {
    await this.tail;
  }
}
