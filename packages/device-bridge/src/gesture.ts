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

export function encodeTouch(packet: TouchPacket): Buffer {
  const { action, point, frame } = packet;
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
  if (
    code === undefined ||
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
  const bytes = Buffer.alloc(32);
  bytes[0] = 2;
  bytes[1] = code;
  bytes.writeBigUInt64BE(0n, 2);
  bytes.writeUInt32BE(point.x, 10);
  bytes.writeUInt32BE(point.y, 14);
  bytes.writeUInt16BE(frame.width, 18);
  bytes.writeUInt16BE(frame.height, 20);
  bytes.writeUInt16BE(code === 0 || code === 2 ? 65535 : 0, 22);
  return bytes;
}
