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

// A deliberate subset of scrcpy's INJECT_TEXT contract: one printable ASCII
// character from a focused keyboard event. No paste, IME or clipboard channel.
export function isPreviewText(value: unknown): value is string {
  return typeof value === "string" && /^[ -~]$/.test(value);
}

export function encodeText(packet: TextPacket): Buffer {
  if (!isPreviewText(packet.text)) throw new Error("preview-text-invalid");
  const bytes = Buffer.alloc(6);
  bytes[0] = 1;
  bytes.writeUInt32BE(1, 1);
  bytes[5] = packet.text.charCodeAt(0);
  return bytes;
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
