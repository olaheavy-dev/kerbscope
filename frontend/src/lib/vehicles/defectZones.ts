import { sentenceCase } from "@/lib/vehicles/carName";
import {
  isHighStopLamp,
  isInteriorMirror,
  isPlateLamp,
  isUnderMiddle,
  markedEnd,
  placeOf,
} from "@/components/car3d/place";
import type { PicturePoints, Point } from "./picturePoints";

/** Where an MOT item's part is on the picture. Hidden means the car itself is in the way. */
export interface PartSpot {
  x: number;
  y: number;
  hidden: boolean;
}

export const HIDDEN_PIN_NOTE = "A dashed pin marks a part the car hides in this picture.";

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

/** The part an MOT item names, or null when it has no one place on the picture. */
export function partSpotFor(car: PicturePoints, zone: string, text: string): PartSpot | null {
  const { side } = placeOf(zone, text);
  const end = markedEnd(zone, text);
  // With no side, or both, the pin goes on the side you can see. The page says so in words.
  const far = side === "offside";
  const rear = end === "rear";
  // Under the car at the back, where the pipe ends.
  const underRear = (): PartSpot => spot(far ? car.farExhaust : car.exhaust, true);

  if (/brakes?$/.test(zone)) {
    if (rear) return spot(far ? car.farRearWheel : car.rearWheel, far);
    return spot(far ? car.farFrontWheel : car.frontWheel, far);
  }
  if (/tyres?$/.test(zone)) {
    if (rear) return far ? spot(car.farRearWheel, true, [0, 10]) : spot(car.rearTyre);
    // The front bumper obscures the tyre on the far side.
    return far ? spot(car.farFrontWheel, true) : spot(car.frontTyre);
  }
  if (/suspension$/.test(zone)) {
    if (rear)
      return far ? spot(car.farRearWheel, true, [0, -8]) : spot(car.rearWheel, false, [-1, -17]);
    return far ? spot(car.farFrontWheel, true, [0, -22]) : spot(car.frontStrut);
  }
  if (/lights$/.test(zone)) {
    if (isPlateLamp(zone, text)) return spot(car.tailLamp, true, [0, 12]);
    if (isHighStopLamp(zone, text)) {
      return spot(car.rearGlass, true);
    }
    if (rear) return spot(car.tailLamp, far, far ? [-26, 4] : undefined);
    if (/\bfog\b/i.test(text)) return spot(far ? car.farFogLamp : car.fogLamp);
    return spot(far ? car.farHeadlamp : car.headlamp);
  }

  // On the lowest edge of the side, between the wheels you can see. The true middle is behind the front
  // wheel here, and a pin on that wheel would say "front".
  if (isUnderMiddle(zone, text)) return spot(car.sill, true);

  switch (zone) {
    case "windscreen":
      return spot(car.windscreen);
    case "rear_glass":
      return spot(car.rearGlass, true);
    case "mirrors":
      if (isInteriorMirror(zone, text)) {
        return spot(car.windscreen);
      }
      return far ? spot(car.farMirror, true) : spot(car.mirror);
    case "engine_bay":
      return rear ? underRear() : spot(car.bonnet);
    case "chassis_underbody": {
      // Only a sill has a place on the photo. A sub-frame or a floor is under the car.
      if (!/\bsills?\b/i.test(text)) return null;
      const along: Point = end === "front" ? [-12, 5] : rear ? [9, -4.5] : [0, 0];
      return spot(car.sill, far, far ? [along[0] - 32, along[1] + 8] : along);
    }
    case "exhaust_emissions":
      if (end === "front") {
        // The front pipe is hidden underneath, between the front wheels.
        const [x, y] = car.frontWheel;
        const [farX, farY] = car.farFrontWheel;
        return spot([(x + farX) / 2, (y + farY) / 2], true);
      }
      return underRear();
    default:
      return null;
  }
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

/** A short name for the marked part, with no side: the MOT text can name both, and its card says which. */
export function partNameOf(zone: string, text = ""): string {
  if (zone === "chassis_underbody") return /\bsills?\b/i.test(text) ? "Sill" : "Underneath";
  if (zone === "engine_bay") {
    const isOil = /\boil\b/i.test(text);
    // These can be anywhere on a car, so the name is only what the record names.
    if (!isOil && /\bbattery\b/i.test(text)) return "Battery";
    if (!isOil && /\bcoolant\b/i.test(text)) return "Coolant";
    // Oil at the rear, or with no end given, is not in the engine bay.
    if (text && markedEnd(zone, text) !== "front") return "Underneath";
  }
  return sentenceCase(formatDefectZoneLabel(zone).replace(/\b(left|right) /, ""));
}

export type NameSide = "right" | "left" | "below" | "above";

// The name box, in pixels: one line of small text, a little space, and the pin it stands next to.
const NAME_LETTER_PX = 8;
const NAME_PADDING_PX = 16;
const NAME_HEIGHT_PX = 24;
const PIN_RADIUS_PX = 24;
const NAME_GAP_PX = 6;
/** The picture has 16 px of empty card on each side, and a name can use most of it. */
const NAME_OVERHANG_PX = 12;

/**
 * Where a pin's part name fits, on the narrowest phone, without leaving the picture or covering
 * another pin. Null when it fits nowhere: the pin still has its number, and the list has the name.
 */
export function nameSideFor(
  name: string,
  pin: { x: number; y: number },
  others: readonly { x: number; y: number }[],
  heightOverWidth: number,
): NameSide | null {
  const width = NARROW_STAGE_WIDTH_PX;
  const height = width * heightOverWidth;
  const toPx = ({ x, y }: { x: number; y: number }) => ({
    px: (x / 100) * width,
    py: (y / 100) * height,
  });
  const { px, py } = toPx(pin);
  const boxWidth = name.length * NAME_LETTER_PX + NAME_PADDING_PX;
  const away = PIN_RADIUS_PX + NAME_GAP_PX;
  const centres: Record<NameSide, { px: number; py: number }> = {
    right: { px: px + away + boxWidth / 2, py },
    left: { px: px - away - boxWidth / 2, py },
    below: { px, py: py + away + NAME_HEIGHT_PX / 2 },
    above: { px, py: py - away - NAME_HEIGHT_PX / 2 },
  };
  const isFree = (side: NameSide) => {
    const centre = centres[side];
    return (
      centre.px >= boxWidth / 2 - NAME_OVERHANG_PX &&
      centre.px <= width - boxWidth / 2 + NAME_OVERHANG_PX &&
      centre.py >= NAME_HEIGHT_PX / 2 &&
      centre.py <= height - NAME_HEIGHT_PX / 2 &&
      others
        .map(toPx)
        .every(
          (other) =>
            Math.abs(other.px - centre.px) > boxWidth / 2 + PIN_RADIUS_PX ||
            Math.abs(other.py - centre.py) > NAME_HEIGHT_PX / 2 + PIN_RADIUS_PX,
        )
    );
  };
  return (["right", "left", "below", "above"] as const).find(isFree) ?? null;
}
