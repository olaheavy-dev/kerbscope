export interface Point {
  left: number;
  top: number;
}

/** Pins are 44 px wide, so this keeps a small gap between them. */
export const PIN_GAP = 46;
const EDGE = 24;

/**
 * Places each pin as near its part as it can go without touching another pin or leaving the stage.
 * It looks at the exact spot first, then at wider and wider circles round it.
 */
export function layoutPins(
  wanted: readonly Point[],
  stage: { width: number; height: number },
  // A number can cover a whole brake disc on a phone. Keep its centre free for the highlight.
  highlights: readonly Point[] = [],
): Point[] {
  const keepInside = ({ left, top }: Point): Point => ({
    left: Math.min(stage.width - EDGE, Math.max(EDGE, left)),
    top: Math.min(stage.height - EDGE, Math.max(EDGE, top)),
  });
  const placed: Point[] = [];
  for (const spot of wanted) {
    const start = keepInside(spot);
    const room = (point: Point) =>
      Math.min(
        ...highlights.map((part) => Math.hypot(part.left - point.left, part.top - point.top)),
        ...placed.map((other) => Math.hypot(other.left - point.left, other.top - point.top)),
      );
    let best = start;
    let bestRoom = room(start);
    const reach = Math.max(stage.width, stage.height);
    for (let radius = PIN_GAP / 2; bestRoom < PIN_GAP && radius < reach; radius += PIN_GAP / 4) {
      for (let step = 0; step < 24; step += 1) {
        const angle = (step / 24) * Math.PI * 2;
        const candidate = keepInside({
          left: start.left + Math.cos(angle) * radius,
          top: start.top + Math.sin(angle) * radius,
        });
        const candidateRoom = room(candidate);
        if (candidateRoom <= bestRoom) continue;
        best = candidate;
        bestRoom = candidateRoom;
        if (bestRoom >= PIN_GAP) break;
      }
    }
    placed.push(best);
  }
  return placed;
}
