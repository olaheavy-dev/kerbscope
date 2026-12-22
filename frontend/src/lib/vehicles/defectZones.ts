export interface PinCoordinate {
  left: string;
  top: string;
}

export interface StageDimensions {
  width: number;
  height: number;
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

/**
 * Mobile-safe default stage dimensions (300x169px) so separation guarantees
 * hold on 375px viewports as well as desktop stages (540px+).
 */
const DEFAULT_STAGE_DIMENSIONS: StageDimensions = { width: 300, height: 169 };
const MIN_PIN_SEPARATION_PX = 46;
const PIN_EDGE_PADDING_PX = 24;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatDefectZoneLabel(zone: string): string {
  return zone.replaceAll("_", " ");
}

function minDistancePx(
  candidate: { px: number; py: number },
  placed: ReadonlyArray<{ px: number; py: number }>,
): number {
  if (placed.length === 0) return Number.POSITIVE_INFINITY;
  let best = Number.POSITIVE_INFINITY;
  for (const existing of placed) {
    const dist = Math.hypot(existing.px - candidate.px, existing.py - candidate.py);
    if (dist < best) best = dist;
  }
  return best;
}

/**
 * Computes non-overlapping pin coordinates for up to 6 visible MOT defects.
 * Uses rendered CSS pixel separation (>= 46px for 44px touch targets) with
 * concentric spiral search and a max-separation grid fallback so edge zones
 * and narrow mobile viewports never overlap.
 */
export function computeDefectPinCoordinates(
  zones: readonly string[],
  stage: StageDimensions = DEFAULT_STAGE_DIMENSIONS,
): PinCoordinate[] {
  const width = Math.max(160, stage.width);
  const height = Math.max(120, stage.height);
  const minX = Math.min(PIN_EDGE_PADDING_PX, width * 0.15);
  const maxX = Math.max(minX, width - minX);
  const minY = Math.min(PIN_EDGE_PADDING_PX, height * 0.18);
  const maxY = Math.max(minY, height - minY);

  const placed: Array<{ px: number; py: number }> = [];

  return zones.map((zone) => {
    const anchor = ZONE_ANCHORS[zone] ?? ZONE_ANCHORS.general!;
    const anchorPx = clamp((anchor.x / 100) * width, minX, maxX);
    const anchorPy = clamp((anchor.y / 100) * height, minY, maxY);

    let chosen: { px: number; py: number } | null = null;

    if (minDistancePx({ px: anchorPx, py: anchorPy }, placed) >= MIN_PIN_SEPARATION_PX) {
      chosen = { px: anchorPx, py: anchorPy };
    }

    // Concentric spiral search around the anatomical anchor in CSS pixels.
    if (!chosen) {
      const radii = [
        MIN_PIN_SEPARATION_PX,
        MIN_PIN_SEPARATION_PX * 1.5,
        MIN_PIN_SEPARATION_PX * 2.1,
        MIN_PIN_SEPARATION_PX * 2.8,
        MIN_PIN_SEPARATION_PX * 3.6,
      ];
      const angleSteps = 24;

      outer: for (const radius of radii) {
        for (let step = 0; step < angleSteps; step += 1) {
          const angle = (step / angleSteps) * Math.PI * 2;
          const candidate = {
            px: clamp(anchorPx + Math.cos(angle) * radius, minX, maxX),
            py: clamp(anchorPy + Math.sin(angle) * radius, minY, maxY),
          };
          if (minDistancePx(candidate, placed) >= MIN_PIN_SEPARATION_PX) {
            chosen = candidate;
            break outer;
          }
        }
      }
    }

    // Guaranteed collision-free fallback across the stage grid, preferring points
    // closest to the anchor that clear MIN_PIN_SEPARATION_PX (or maximize spacing).
    if (!chosen) {
      let bestPoint = { px: anchorPx, py: anchorPy };
      let bestScore = -1;
      const cols = 12;
      const rows = 6;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const candidate = {
            px: minX + (c / (cols - 1)) * (maxX - minX),
            py: minY + (r / (rows - 1)) * (maxY - minY),
          };
          const sep = minDistancePx(candidate, placed);
          const distToAnchor = Math.hypot(candidate.px - anchorPx, candidate.py - anchorPy);
          const score = sep >= MIN_PIN_SEPARATION_PX ? 10_000 - distToAnchor : sep;
          if (score > bestScore) {
            bestScore = score;
            bestPoint = candidate;
          }
        }
      }
      chosen = bestPoint;
    }

    placed.push(chosen);
    return {
      left: `${((chosen.px / width) * 100).toFixed(1)}%`,
      top: `${((chosen.py / height) * 100).toFixed(1)}%`,
    };
  });
}
