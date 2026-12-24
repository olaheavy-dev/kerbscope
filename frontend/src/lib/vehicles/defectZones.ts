import { placeOf } from "@/components/car3d/place";
import type { PicturePoints, Point } from "./picturePoints";

/** The photo, or one of the two drawings on the case page. */
export type PictureView = "hero" | "front-axle" | "underbody";

/** Where an MOT item's part is on the picture. Hidden means the car itself is in the way. */
export interface PartSpot {
  x: number;
  y: number;
  hidden: boolean;
  /** The car has only one, so the page must not say that a side is missing. */
  only?: true;
}

const MIN_PIN_SEPARATION_PX = 46;
const PIN_EDGE_PADDING_PX = 4;
/** A narrow phone. Pins that clear each other here clear each other on every wider screen. */
const NARROW_STAGE_WIDTH_PX = 270;

export function formatDefectZoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

const spot = ([x, y]: Point, hidden = false, [dx, dy]: Point = [0, 0]): PartSpot => ({
  x: Math.min(100, Math.max(0, x + dx)),
  y: Math.min(100, Math.max(0, y + dy)),
  hidden,
});

/** "Rear view mirror" alone is the one inside. With a side, or a door, it is outside. */
const isInteriorMirror = (text: string, side: string | null) =>
  side === null && /\brear[\s-]?view\b/i.test(text) && !/\b(?:door|exterior|wing)\b/i.test(text);

const isSubframe = (text: string) => /\bsub-?frames?\b/i.test(text);

function heroSpot(car: PicturePoints, zone: string, text: string): PartSpot | null {
  const { side, end } = placeOf(zone, text);
  // With no side, or both, the pin goes on the side you can see. The page says so in words.
  const far = side === "offside";
  const rear = end === "rear";
  // The far rear corner is behind the car, about this far from the near one.
  const across: Point = [-30, 8];

  if (/brakes?$/.test(zone)) {
    if (rear) return spot(car.rearWheel, far, far ? across : undefined);
    return spot(far ? car.farFrontWheel : car.frontWheel, far);
  }
  if (/tyres?$/.test(zone)) {
    if (rear) return spot(car.rearWheel, far, far ? [-30, 18] : [0, 12]);
    // The bottom of the far front tyre shows under the bumper.
    if (far) return spot(car.farFrontWheel);
    return spot(car.frontWheel, false, [0, (100 - car.frontWheel[1]) * 0.6]);
  }
  if (/suspension$/.test(zone)) {
    if (rear) return spot(car.rearWheel, far, far ? [-30, -8] : [-1, -17]);
    return far ? spot(car.farFrontWheel, true, [0, -22]) : spot(car.frontStrut);
  }
  if (/lights$/.test(zone)) {
    if (/\bplate\b/i.test(text)) return { ...spot(car.tailLamp, true, [0, 12]), only: true };
    if (/\b(?:high[\s-]?level|cent(?:re|er))\b/i.test(text)) {
      return { ...spot(car.rearGlass, true), only: true };
    }
    if (rear) return spot(car.tailLamp, far, far ? [-26, 4] : undefined);
    return spot(
      far ? car.farHeadlamp : car.headlamp,
      false,
      /\bfog\b/i.test(text) ? [0, 24] : [0, 0],
    );
  }

  switch (zone) {
    case "windscreen":
      return spot(car.windscreen);
    case "rear_glass":
      return spot(car.rearGlass, true);
    case "mirrors":
      if (/\b(?:interior|inside)\b/i.test(text) || isInteriorMirror(text, side)) {
        return { ...spot(car.windscreen), only: true };
      }
      return far ? spot(car.farMirror, true) : spot(car.mirror);
    case "engine_bay":
      return spot(car.bonnet);
    case "chassis_underbody": {
      // Only a sill has a place on the photo. A sub-frame or a floor is under the car.
      if (!/\bsills?\b/i.test(text)) return null;
      const along: Point = end === "front" ? [-12, 4] : rear ? [9, -3] : [0, 0];
      return spot(car.sill, far, far ? [along[0] - 32, along[1] + 8] : along);
    }
    case "exhaust_emissions":
      return spot(car.rearWheel, true, far ? [-20, 14] : [4, 9]);
    default:
      return null;
  }
}

/** The drawing shows only the front brakes and suspension, with the nearside on the left. */
function frontAxleSpot(zone: string, text: string): PartSpot | null {
  const { side, end } = placeOf(zone, text);
  if (end === "rear") return null;
  const far = side === "offside";
  if (/(?:brakes?|tyres?)$/.test(zone)) return spot([far ? 81.7 : 18.3, 60.7]);
  if (end === "front" && isSubframe(text)) return { ...spot([50, 50]), only: true };
  if (/suspension$/.test(zone)) return spot([far ? 75 : 25, 34]);
  return null;
}

/** The drawing looks up from below: the nose is on the left and the nearside is at the top. */
function underbodySpot(zone: string, text: string): PartSpot | null {
  const { side, end } = placeOf(zone, text);
  const far = side === "offside";
  if (/(?:brakes?|tyres?|suspension)$/.test(zone)) {
    return spot([end === "rear" ? 75.3 : 24.7, far ? 76.5 : 18]);
  }
  if (isSubframe(text) && end !== null) {
    return { ...spot([end === "rear" ? 75.3 : 24.7, 47]), only: true };
  }
  if (zone === "chassis_underbody") {
    if (!/\bsills?\b/i.test(text)) return null;
    return spot([end === "front" ? 33 : end === "rear" ? 67 : 50, far ? 74.5 : 25.5]);
  }
  return zone === "exhaust_emissions" ? spot([72, 50]) : null;
}

/** The part an MOT item names, or null when it has no one place on this picture. */
export function partSpotFor(
  view: PictureView,
  car: PicturePoints,
  zone: string,
  text: string,
): PartSpot | null {
  if (view === "front-axle") return frontAxleSpot(zone, text);
  if (view === "underbody") return underbodySpot(zone, text);
  return heroSpot(car, zone, text);
}

/**
 * Puts each pin on its part, or as near as it can go without covering another pin. The page draws
 * a line from a pin that had to move back to its part. All values are per cent of the picture.
 */
export function layOutPins(
  spots: readonly Pick<PartSpot, "x" | "y">[],
  heightOverWidth: number,
): { x: number; y: number }[] {
  const width = NARROW_STAGE_WIDTH_PX;
  const height = width * heightOverWidth;
  const keepIn = (value: number, size: number) =>
    Math.min(size - PIN_EDGE_PADDING_PX, Math.max(PIN_EDGE_PADDING_PX, value));
  const placed: { px: number; py: number }[] = [];
  const clearance = (px: number, py: number) =>
    Math.min(Infinity, ...placed.map((pin) => Math.hypot(pin.px - px, pin.py - py)));

  return spots.map(({ x, y }) => {
    const px = keepIn((x / 100) * width, width);
    const py = keepIn((y / 100) * height, height);
    let best = { px, py };
    let bestClearance = clearance(px, py);
    for (let radius = 6; bestClearance < MIN_PIN_SEPARATION_PX && radius <= width; radius += 6) {
      for (let step = 0; step < 32 && bestClearance < MIN_PIN_SEPARATION_PX; step += 1) {
        const angle = (step / 32) * Math.PI * 2 - Math.PI / 2;
        const candidate = {
          px: keepIn(px + Math.cos(angle) * radius, width),
          py: keepIn(py + Math.sin(angle) * radius, height),
        };
        const gap = clearance(candidate.px, candidate.py);
        if (gap > bestClearance) {
          best = candidate;
          bestClearance = gap;
        }
      }
    }
    placed.push(best);
    return { x: (best.px / width) * 100, y: (best.py / height) * 100 };
  });
}
