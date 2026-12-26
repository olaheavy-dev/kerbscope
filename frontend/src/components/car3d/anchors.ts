import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import type { End, Place, Side } from "./place";
import { hasModel, MODELS, measuresOf } from "./shapes";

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
  const { belt, cabin, frontAxle, halfLength, halfWidth, rearAxle, sill } = shape;
  const wheelRadius =
    end === "rear" ? (shape.rearWheelRadius ?? shape.wheelRadius) : shape.wheelRadius;
  const outward = side === null ? 0 : side === "offside" ? 1 : -1;
  const flank = outward * (halfWidth + 0.03);
  const lamp = outward * (halfWidth - 0.25);
  const axle = end === "rear" ? rearAxle : end === "front" ? frontAxle : 0;
  // Without a side, the part is still at one end of the car.
  const faces = side ?? end;
  const glass = cabin.base + cabin.height * 0.55;
  const panel = sill + (belt - sill) * 0.56;

  const points = hasModel(archetype) ? MODELS[archetype].points : null;
  if (points) {
    if (zone === "rear_glass")
      return {
        position: [(cabin.rear[0] + cabin.rear[1]) / 2, points.rearGlassHeight, 0],
        faces: "rear",
      };
    const index = end === "rear" ? 1 : 0;
    if (/brakes?$/.test(zone))
      return { position: [axle, wheelRadius, outward * points.disc[index]], faces };
    if (/tyres?$/.test(zone))
      return {
        position: [axle + Math.sign(axle) * 0.2, 0.12, outward * points.tyre[index]],
        faces,
      };
    if (zone === "mirrors") {
      const [x, y, z] = points.mirror;
      return { position: [x, y, outward * z], faces: side };
    }
    if (end && /lights$/.test(zone)) {
      const [x, y, z] = end === "front" ? points.frontLight : points.rearLight;
      return { position: [x, y, outward * z], faces: end };
    }
    if (end && /suspension$/.test(zone)) {
      const [x, y, z] = end === "front" ? points.frontSpring : points.rearSpring;
      return { position: [x, y, outward * z], faces };
    }
  }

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
export function isOutOfSight(
  { faces, position }: Anchor,
  camera: { x: number; z: number },
): boolean {
  if (faces === "front") return camera.x < -0.6;
  if (faces === "rear") return camera.x > 0.6;
  if (faces === "offside") return camera.z < position[2];
  if (faces === "nearside") return camera.z > position[2];
  return true;
}
