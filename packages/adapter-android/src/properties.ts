import { readBoundedFile } from "../../runtime/src/bounded-file";

export function readProperty(source: string, key: string): string | undefined {
  const values: string[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^[#!]/.test(line)) continue;
    const separator = line.indexOf("=");
    if (separator < 0 || line.slice(0, separator).trim() !== key) continue;
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(
        /\\u([\da-fA-F]{4})|\\([\\:= #!])/g,
        (_, unicode: string | undefined, escaped: string | undefined) => {
          if (unicode) return String.fromCharCode(parseInt(unicode, 16));
          return escaped ?? "";
        },
      );
    if (!value || [...value].some((char) => char.charCodeAt(0) < 32)) return;
    values.push(value);
  }
  return values.length === 1 ? values[0] : undefined;
}

export async function localProperty(root: string, path: string, key: string) {
  try {
    const data = await readBoundedFile(root, path, 64 * 1024);
    return readProperty(data.toString("utf8"), key);
  } catch {
    return undefined;
  }
}
