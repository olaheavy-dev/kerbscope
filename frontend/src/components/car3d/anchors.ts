import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import type { End, Place, Side } from "./place";
import { measuresOf } from "./shapes";

export interface Anchor {
  position: readonly [x: number, y: number, z: number];
  /** The way the part faces, so the page can tell when it is behind the car. */
  faces: End | Side | null;
}

/**
 * Where an MOT item sits on a body shape. When the MOT text names no side, or both, the pin goes
 * on the centre line. When it names no axle it goes midway, so the car never adds a detail.
 */
export function anchorFor(zone: string, place: Place, archetype: VehicleArchetype): Anchor {
  const shape = measuresOf(archetype);
  const { end } = place;
  const side = place.side === "both" ? null : place.side;
  const { belt, cabin, frontAxle, halfLength, halfWidth, rearAxle, sill, wheelRadius } = shape;
  const outward = side === null ? 0 : side === "offside" ? 1 : -1;
  const flank = outward * (halfWidth + 0.03);
  const lamp = outward * (halfWidth - 0.25);
  const axle = end === "rear" ? rearAxle : end === "front" ? frontAxle : 0;
  // Without a side, the part is still at one end of the car.
  const faces = side ?? end;
  const glass = cabin.base + cabin.height * 0.55;
  const panel = sill + (belt - sill) * 0.56;

  if (/brakes?$/.test(zone)) return { position: [axle, wheelRadius, flank], faces };
  if (/tyres?$/.test(zone)) {
    return { position: [axle + Math.sign(axle) * 0.2, 0.12, flank], faces };
  }
  if (/suspension$/.test(zone)) {
    return { position: [axle, wheelRadius + shape.archRadius + 0.07, flank], faces };
  }

  if (/lights$/.test(zone)) {
    if (end === "front") {
      return { position: [halfLength - 0.16, panel + 0.03, lamp], faces: "front" };
    }
    if (end === "rear") {
      const height = sill + (belt - sill) * 0.77;
      return { position: [-halfLength + 0.1, height, lamp], faces: "rear" };
    }
    return { position: [0, panel, flank], faces: side };
  }

  switch (zone) {
    case "windscreen":
      return {
        position: [(cabin.front[0] + cabin.front[1]) / 2 + 0.07, glass, 0],
        faces: "front",
      };
    case "rear_glass":
      return {
        position: [Math.max(-halfLength, (cabin.rear[0] + cabin.rear[1]) / 2 - 0.07), glass, 0],
        faces: "rear",
      };
    case "mirrors":
      return {
        position: [cabin.front[0] - 0.34, cabin.base + 0.15, outward * (halfWidth + 0.11)],
        faces: side,
      };
    case "engine_bay":
      return {
        position: [(cabin.front[0] + halfLength) / 2 - 0.1, belt - 0.03, 0],
        faces: "front",
      };
    case "chassis_underbody":
      return { position: [axle * 0.6, sill, flank], faces };
    case "exhaust_emissions":
      return { position: [-halfLength, sill + 0.12, lamp], faces: "rear" };
    default:
      return { position: [axle * 0.6, panel, flank], faces };
  }
}

/**
 * True when the reader cannot see the part from here: it is on the far side or end of the car, or
 * the MOT text does not place it on any one side or end.
 */
export function isOutOfSight({ faces }: Anchor, camera: { x: number; z: number }): boolean {
  if (faces === "front") return camera.x < -0.6;
  if (faces === "rear") return camera.x > 0.6;
  if (faces === "offside") return camera.z < -0.4;
  if (faces === "nearside") return camera.z > 0.4;
  return true;
}
