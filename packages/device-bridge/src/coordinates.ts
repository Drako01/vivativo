export interface Size {
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}
// Map only points within the actual aspect-fit image. Coordinates outside the viewport never reach Android.
export function mapTouch(
  point: Point,
  viewport: Size,
  frame: Size,
): Point | undefined {
  if (
    ![
      point.x,
      point.y,
      viewport.width,
      viewport.height,
      frame.width,
      frame.height,
    ].every(Number.isFinite) ||
    viewport.width <= 0 ||
    viewport.height <= 0 ||
    frame.width <= 0 ||
    frame.height <= 0
  )
    return;
  const scale = Math.min(
    viewport.width / frame.width,
    viewport.height / frame.height,
  );
  const offsetX = (viewport.width - frame.width * scale) / 2;
  const offsetY = (viewport.height - frame.height * scale) / 2;
  const x = (point.x - offsetX) / scale;
  const y = (point.y - offsetY) / scale;
  if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return;
  return { x: Math.floor(x), y: Math.floor(y) };
}
