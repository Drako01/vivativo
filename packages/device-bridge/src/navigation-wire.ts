const KEY_CODES = {
  back: 4,
  home: 3,
  overview: 187,
  enter: 66,
  delete: 67,
  forwardDelete: 112,
  left: 21,
  right: 22,
  up: 19,
  down: 20,
  tab: 61,
} as const;

export type PreviewKey = keyof typeof KEY_CODES;

export function isPreviewKey(value: unknown): value is PreviewKey {
  return typeof value === "string" && Object.hasOwn(KEY_CODES, value);
}

export interface KeyPacket {
  key: PreviewKey;
}

export interface TextPacket {
  text: string;
}

/**
 * Accented letters the pinned server can type: it splits them into a dead key
 * and a base letter (`KeyComposition.java`). Others are silently dropped by the
 * device, so they are not accepted.
 */
export const ACCENTED_TEXT =
  "ÀÈÌÒÙàèìòùÁÉÍÓÚÝáéíóúýÂÊÎÔÛâêîôûÃÑÕãñõÄËÏÖÜäëïöüÿ";

// A deliberate subset of scrcpy's INJECT_TEXT contract: one character from a
// focused keyboard event. No paste, IME or clipboard channel.
export function isPreviewText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length === 1 &&
    (/^[ -~]$/.test(value) || ACCENTED_TEXT.includes(value))
  );
}

export function encodeText(packet: TextPacket): Buffer {
  if (!isPreviewText(packet.text)) throw new Error("preview-text-invalid");
  const text = Buffer.from(packet.text, "utf8");
  const header = Buffer.alloc(5);
  header[0] = 1;
  header.writeUInt32BE(text.length, 1);
  return Buffer.concat([header, text]);
}

export function encodeKeyPress(packet: KeyPacket): Buffer {
  if (!isPreviewKey(packet.key)) throw new Error("preview-key-invalid");
  const code = KEY_CODES[packet.key];
  // Two complete 14-byte scrcpy INJECT_KEYCODE messages, down then up.
  const bytes = Buffer.alloc(28);
  bytes.writeUInt32BE(code, 2);
  bytes[15] = 1;
  bytes.writeUInt32BE(code, 16);
  return bytes;
}
