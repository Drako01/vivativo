export type PreviewKey = "back" | "home" | "overview" | "enter" | "delete";

export function isPreviewKey(value: unknown): value is PreviewKey {
  return (
    value === "back" ||
    value === "home" ||
    value === "overview" ||
    value === "enter" ||
    value === "delete"
  );
}

export interface KeyPacket {
  key: PreviewKey;
}

export function encodeKeyPress(packet: KeyPacket): Buffer {
  if (!isPreviewKey(packet.key)) throw new Error("preview-key-invalid");
  const codes: Record<PreviewKey, number> = {
    back: 4,
    home: 3,
    overview: 187,
    enter: 66,
    delete: 67,
  };
  // Two complete 14-byte scrcpy INJECT_KEYCODE messages, down then up.
  const bytes = Buffer.alloc(28);
  bytes.writeUInt32BE(codes[packet.key], 2);
  bytes[15] = 1;
  bytes.writeUInt32BE(codes[packet.key], 16);
  return bytes;
}
