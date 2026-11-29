// Reads only the schema table of a SQLite file (https://sqlite.org/fileformat2.html)
// through a read-only file handle: names and types, never rows of user tables.
import { open } from "node:fs/promises";

export interface SqliteObject {
  type: string;
  name: string;
}

const magic = Buffer.from("SQLite format 3\0");
const maxPages = 1024;
const maxObjects = 500;

const invalid = () => new Error("sqlite-schema-unreadable");

/** A big-endian base-128 integer of up to nine bytes. */
function varint(bytes: Buffer, offset: number): [number, number] {
  let value = 0;
  for (let index = 0; index < 9; index++) {
    const byte = bytes[offset + index];
    if (byte === undefined) throw invalid();
    if (index === 8) return [value * 256 + byte, offset + 9];
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) return [value, offset + index + 1];
  }
  throw invalid();
}

/** The first two columns of a record: the object's type and name. */
function typeAndName(record: Buffer): SqliteObject | undefined {
  const [headerSize, first] = varint(record, 0);
  let cursor = first;
  const sizes: number[] = [];
  while (cursor < headerSize && sizes.length < 2) {
    const [serial, next] = varint(record, cursor);
    cursor = next;
    // Both columns are text, whose serial types are odd and at least 13.
    if (serial < 13 || serial % 2 === 0) return;
    sizes.push((serial - 13) / 2);
  }
  if (sizes.length < 2 || headerSize + sizes[0]! + sizes[1]! > record.length)
    return;
  const split = headerSize + sizes[0]!;
  return {
    type: record.toString("utf8", headerSize, split),
    name: record.toString("utf8", split, split + sizes[1]!),
  };
}

export async function sqliteSchema(
  path: string,
): Promise<{ objects: SqliteObject[]; truncated: boolean }> {
  const file = await open(path, "r");
  try {
    const header = Buffer.alloc(100);
    await file.read(header, 0, 100, 0);
    if (!header.subarray(0, 16).equals(magic)) throw invalid();
    const raw = header.readUInt16BE(16);
    const pageSize = raw === 1 ? 65536 : raw;
    const usable = pageSize - header[20]!;
    // UTF-16 databases are not supported.
    if (pageSize < 512 || usable < 480 || header.readUInt32BE(56) !== 1)
      throw invalid();
    const objects: SqliteObject[] = [];
    const pending = [1];
    const seen = new Set<number>();
    let truncated = false;
    while (pending.length) {
      const number = pending.pop()!;
      if (number < 1 || seen.has(number)) throw invalid();
      seen.add(number);
      if (seen.size > maxPages) {
        truncated = true;
        break;
      }
      const page = Buffer.alloc(pageSize);
      const { bytesRead } = await file.read(
        page,
        0,
        pageSize,
        (number - 1) * pageSize,
      );
      if (bytesRead !== pageSize) throw invalid();
      const start = number === 1 ? 100 : 0;
      const kind = page[start];
      if (kind !== 0x0d && kind !== 0x05) throw invalid();
      const cells = page.readUInt16BE(start + 3);
      const pointers = start + (kind === 0x05 ? 12 : 8);
      if (kind === 0x05) pending.push(page.readUInt32BE(start + 8));
      for (let index = 0; index < cells; index++) {
        const offset = page.readUInt16BE(pointers + index * 2);
        if (offset >= pageSize) throw invalid();
        if (kind === 0x05) {
          pending.push(page.readUInt32BE(offset));
          continue;
        }
        const [length, afterLength] = varint(page, offset);
        const [, data] = varint(page, afterLength);
        // Long records keep a prefix in the page; names are at its start.
        const limit = usable - 35;
        const minimum = Math.floor(((usable - 12) * 32) / 255) - 23;
        const spill = minimum + ((length - minimum) % (usable - 4));
        const local =
          length <= limit ? length : spill <= limit ? spill : minimum;
        const found = typeAndName(page.subarray(data, data + local));
        if (!found || found.name.startsWith("sqlite_")) continue;
        if (objects.length >= maxObjects) truncated = true;
        else objects.push(found);
      }
    }
    objects.sort(
      (a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name),
    );
    return { objects, truncated };
  } finally {
    await file.close();
  }
}
