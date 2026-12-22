export interface PinCoordinate {
  left: string;
  top: string;
}

/**
 * Calibrated 3/4 front-left studio cutout coordinates (percentage of image box).
 * Nose faces left: front-left wheel hub ~49%/73%, rear-left wheel hub ~85%/64%,
 * headlamps ~26%/52%, windscreen ~45%/26%, rear exhaust ~91%/66%.
 */
const ZONE_ANCHORS: Record<string, { x: number; y: number }> = {
  front_left_brake: { x: 49, y: 73 },
  front_right_brake: { x: 24, y: 74 },
  front_brakes: { x: 47, y: 73 },
  rear_left_brake: { x: 85, y: 63 },
  rear_right_brake: { x: 81, y: 60 },
  rear_brakes: { x: 84, y: 63 },
  brakes: { x: 49, y: 73 },

  front_left_tyre: { x: 49, y: 80 },
  front_right_tyre: { x: 24, y: 80 },
  front_tyres: { x: 47, y: 80 },
  rear_left_tyre: { x: 85, y: 70 },
  rear_right_tyre: { x: 81, y: 67 },
  rear_tyres: { x: 85, y: 70 },
  tyres: { x: 49, y: 80 },

  front_left_suspension: { x: 48, y: 58 },
  front_right_suspension: { x: 30, y: 58 },
  front_suspension: { x: 48, y: 58 },
  rear_left_suspension: { x: 83, y: 52 },
  rear_right_suspension: { x: 79, y: 49 },
  rear_suspension: { x: 83, y: 52 },
  suspension: { x: 48, y: 58 },

  front_lights: { x: 26, y: 52 },
  rear_lights: { x: 91, y: 48 },
  windscreen: { x: 45, y: 26 },
  rear_glass: { x: 84, y: 27 },
  mirrors: { x: 56, y: 36 },
  engine_bay: { x: 32, y: 42 },
  chassis_underbody: { x: 67, y: 74 },
  exhaust_emissions: { x: 91, y: 66 },
  general: { x: 64, y: 46 },
};

const CLUSTER_OFFSETS: ReadonlyArray<{ dx: number; dy: number }> = [
  { dx: 0, dy: 0 },
  { dx: -10, dy: -8 },
  { dx: 10, dy: -8 },
  { dx: -10, dy: 9 },
  { dx: 10, dy: 9 },
  { dx: 0, dy: -16 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatDefectZoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

/**
 * Computes non-overlapping pin coordinates for up to 6 visible MOT defects.
 * Defects that map to the same (or nearby) anchor fan out in a compact cluster
 * so every 44px pin remains visible and individually tappable.
 */
export function computeDefectPinCoordinates(zones: readonly string[]): PinCoordinate[] {
  const placed: Array<{ x: number; y: number }> = [];

  return zones.map((zone) => {
    const anchor = ZONE_ANCHORS[zone] ?? ZONE_ANCHORS.general!;
    let chosen = { x: anchor.x, y: anchor.y };

    for (const offset of CLUSTER_OFFSETS) {
      const candidate = {
        x: clamp(anchor.x + offset.dx, 8, 92),
        y: clamp(anchor.y + offset.dy, 14, 88),
      };
      const overlaps = placed.some(
        (existing) => Math.hypot(existing.x - candidate.x, existing.y - candidate.y) < 11,
      );
      if (!overlaps) {
        chosen = candidate;
        break;
      }
    }

    placed.push(chosen);
    return {
      left: `${chosen.x.toFixed(1)}%`,
      top: `${chosen.y.toFixed(1)}%`,
    };
  });
}
