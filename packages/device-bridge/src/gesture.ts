import { mapTouch, type Point, type Size } from "./coordinates";

export interface GestureFrame extends Size {
  generation: number;
}

export type TouchAction = "down" | "move" | "up" | "cancel";

export interface TouchPacket {
  action: TouchAction;
  point: Point;
  frame: GestureFrame;
}

/** Wheel movement in notches; positive is right and up, as Android expects. */
export interface ScrollPacket {
  scroll: Point;
  point: Point;
  frame: GestureFrame;
}

export const MAX_SCROLL_NOTCHES = 16;

// The caller owns a single pointer and must explicitly cancel on resize,
// disconnect or lost focus. This module does not transmit control messages.
export class GestureTracker {
  private frame?: GestureFrame;
  private active?: Point;

  setFrame(frame: GestureFrame): TouchPacket | undefined {
    if (
      !Number.isSafeInteger(frame.generation) ||
      frame.generation <= (this.frame?.generation ?? 0) ||
      !Number.isInteger(frame.width) ||
      !Number.isInteger(frame.height) ||
      frame.width < 1 ||
      frame.height < 1 ||
      frame.width > 8192 ||
      frame.height > 8192
    )
      throw new Error("gesture-frame-invalid");
    const cancel = this.cancel();
    this.frame = { ...frame };
    return cancel;
  }

  cancel(): TouchPacket | undefined {
    const point = this.active;
    this.active = undefined;
    if (point && this.frame)
      return {
        action: "cancel",
        point: { ...point },
        frame: { ...this.frame },
      };
  }

  /** Wheel input is ignored while a pointer is down. */
  scroll(
    generation: number,
    point: Point,
    viewport: Size,
    delta: Point,
  ): ScrollPacket | undefined {
    const frame = this.frame;
    if (!frame || generation !== frame.generation || this.active) return;
    const mapped = mapTouch(point, viewport, frame);
    if (!mapped) return;
    return { scroll: { ...delta }, point: mapped, frame: { ...frame } };
  }

  accept(
    action: "down" | "move" | "up",
    generation: number,
    point: Point,
    viewport: Size,
  ): TouchPacket | undefined {
    const frame = this.frame;
    if (!frame || generation !== frame.generation) return;
    if (action !== "down" && action !== "move" && action !== "up") return;
    if (action === "down" ? this.active : !this.active) return;
    const mapped = mapTouch(point, viewport, frame);
    if (!mapped) return this.cancel();
    this.active = action === "up" ? undefined : { ...mapped };
    return { action, point: mapped, frame: { ...frame } };
  }
}

function assertPosition({
  point,
  frame,
}: Pick<TouchPacket, "point" | "frame">) {
  if (
    ![point.x, point.y, frame.width, frame.height].every(Number.isInteger) ||
    frame.width < 1 ||
    frame.height < 1 ||
    frame.width > 8192 ||
    frame.height > 8192 ||
    point.x < 0 ||
    point.y < 0 ||
    point.x >= frame.width ||
    point.y >= frame.height
  )
    throw new Error("gesture-packet-invalid");
}

/** scrcpy position: x, y as int32 followed by the frame size as uint16. */
function writePosition(
  bytes: Buffer,
  offset: number,
  { point, frame }: Pick<TouchPacket, "point" | "frame">,
) {
  bytes.writeUInt32BE(point.x, offset);
  bytes.writeUInt32BE(point.y, offset + 4);
  bytes.writeUInt16BE(frame.width, offset + 8);
  bytes.writeUInt16BE(frame.height, offset + 10);
}

export function encodeTouch(packet: TouchPacket): Buffer {
  const { action } = packet;
  const code =
    action === "down"
      ? 0
      : action === "up"
        ? 1
        : action === "move"
          ? 2
          : action === "cancel"
            ? 3
            : undefined;
  if (code === undefined) throw new Error("gesture-packet-invalid");
  assertPosition(packet);
  const bytes = Buffer.alloc(32);
  bytes[0] = 2;
  bytes[1] = code;
  bytes.writeBigUInt64BE(0n, 2);
  writePosition(bytes, 10, packet);
  bytes.writeUInt16BE(code === 0 || code === 2 ? 65535 : 0, 22);
  return bytes;
}

export function encodeScroll(packet: ScrollPacket): Buffer {
  assertPosition(packet);
  // The server reads 16 notches as the full signed fixed-point range.
  const fixed = (notches: number) => {
    if (!Number.isFinite(notches) || Math.abs(notches) > MAX_SCROLL_NOTCHES)
      throw new Error("gesture-packet-invalid");
    return Math.min(32767, Math.round((notches / MAX_SCROLL_NOTCHES) * 32768));
  };
  const bytes = Buffer.alloc(21);
  bytes[0] = 3;
  writePosition(bytes, 1, packet);
  bytes.writeInt16BE(fixed(packet.scroll.x), 13);
  bytes.writeInt16BE(fixed(packet.scroll.y), 15);
  return bytes;
}
