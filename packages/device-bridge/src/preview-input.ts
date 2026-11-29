import { GestureTracker, type GestureFrame, type TouchPacket } from "./gesture";
import {
  isPreviewKey,
  isPreviewText,
  type PreviewKey,
} from "./navigation-wire";

export type PreviewInput =
  | { kind: "cancelTouch" }
  | { kind: "key"; key: PreviewKey }
  | { kind: "text"; text: string }
  | {
      kind: "touch";
      action: "down" | "move" | "up";
      generation: number;
      x: number;
      y: number;
      width: number;
      height: number;
    };

export function parsePreviewInput(value: unknown): PreviewInput | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const m = value as Record<string, unknown>;
  if (m.kind === "cancelTouch" && Object.keys(m).length === 1)
    return { kind: "cancelTouch" };
  if (m.kind === "key" && Object.keys(m).length === 2 && isPreviewKey(m.key))
    return { kind: "key", key: m.key };
  if (m.kind === "text" && Object.keys(m).length === 2 && isPreviewText(m.text))
    return { kind: "text", text: m.text };
  if (
    m.kind !== "touch" ||
    Object.keys(m).length !== 7 ||
    (m.action !== "down" && m.action !== "move" && m.action !== "up") ||
    typeof m.generation !== "number" ||
    !Number.isSafeInteger(m.generation) ||
    m.generation < 1 ||
    typeof m.x !== "number" ||
    typeof m.y !== "number" ||
    typeof m.width !== "number" ||
    typeof m.height !== "number" ||
    ![m.x, m.y, m.width, m.height].every(Number.isFinite) ||
    m.width < 1 ||
    m.height < 1 ||
    m.width > 16384 ||
    m.height > 16384 ||
    Math.abs(m.x) > 32768 ||
    Math.abs(m.y) > 32768
  )
    return;
  return {
    kind: "touch",
    action: m.action,
    generation: m.generation,
    x: m.x,
    y: m.y,
    width: m.width,
    height: m.height,
  };
}

export class PreviewInputQueue {
  private readonly gestures = new GestureTracker();
  private tail = Promise.resolve();
  private pending = 0;
  private failed = false;

  constructor(
    private readonly send: (packet: TouchPacket) => Promise<void>,
    private readonly fail: () => void,
    private readonly sendKey?: (key: PreviewKey) => Promise<void>,
    private readonly sendText?: (text: string) => Promise<void>,
  ) {}

  private enqueue(packet?: TouchPacket): void {
    if (packet) this.schedule(() => this.send(packet));
  }

  private schedule(task: () => Promise<void>): void {
    if (this.failed) return;
    if (this.pending >= 16) {
      this.failed = true;
      this.fail();
      return;
    }
    this.pending++;
    this.tail = this.tail
      .then(async () => {
        if (!this.failed) await task();
      })
      .catch(() => {
        this.failed = true;
        this.fail();
      })
      .finally(() => {
        this.pending--;
      });
  }

  setFrame(frame: GestureFrame): void {
    this.enqueue(this.gestures.setFrame(frame));
  }

  accept(input: PreviewInput): void {
    if (input.kind === "cancelTouch") {
      this.cancel();
      return;
    }
    if (input.kind === "key") {
      const send = this.sendKey;
      if (!send) return;
      this.cancel();
      this.schedule(() => send(input.key));
      return;
    }
    if (input.kind === "text") {
      const send = this.sendText;
      if (!send || !isPreviewText(input.text)) return;
      this.cancel();
      this.schedule(() => send(input.text));
      return;
    }
    this.enqueue(
      this.gestures.accept(
        input.action,
        input.generation,
        { x: input.x, y: input.y },
        { width: input.width, height: input.height },
      ),
    );
  }

  cancel(): void {
    this.enqueue(this.gestures.cancel());
  }

  async drain(): Promise<void> {
    await this.tail;
  }
}
