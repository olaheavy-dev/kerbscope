import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { CAR_SHAPES } from "./shapes";

export type Side = "nearside" | "offside";

export interface Anchor {
  position: readonly [x: number, y: number, z: number];
  /** The way the part faces, so the page can tell when it is behind the car. */
  faces: "front" | "rear" | Side | null;
}

const NEARSIDE = /\b(?:near\s?side|n\/?s\/?[fr]?|left)\b/i;
const OFFSIDE = /\b(?:off\s?side|o\/?s\/?[fr]?|right)\b/i;

/** The side an MOT item names, or null when it names neither or both. */
export function sideOf(zone: string, text: string): Side | null {
  if (zone.includes("left")) return "nearside";
  if (zone.includes("right")) return "offside";
  const near = NEARSIDE.test(text);
  const off = OFFSIDE.test(text);
  if (near === off) return null;
  return near ? "nearside" : "offside";
}

/** Parts a car has on both sides, where a missing side is worth telling the reader about. */
export function hasTwoSides(zone: string): boolean {
  return /brake|tyre|suspension|lights|mirrors/.test(zone);
}

/**
 * Where an MOT item sits on a body shape. When the MOT text names no side, the pin goes on the
 * centre line, and when it names no axle it goes midway, so the picture never adds a detail.
 */
export function anchorFor(zone: string, side: Side | null, archetype: VehicleArchetype): Anchor {
  const shape = CAR_SHAPES[archetype];
  const { belt, cabin, frontAxle, halfLength, halfWidth, rearAxle, sill, wheelRadius } = shape;
  const outward = side === null ? 0 : side === "offside" ? 1 : -1;
  const flank = outward * (halfWidth + 0.03);
  const lamp = outward * (halfWidth - 0.25);
  const axle = zone.startsWith("rear") ? rearAxle : zone.startsWith("front") ? frontAxle : 0;
  const glass = cabin.base + cabin.height * 0.55;
  const panel = sill + (belt - sill) * 0.56;

  if (/brakes?$/.test(zone)) return { position: [axle, wheelRadius, flank], faces: side };
  if (/tyres?$/.test(zone)) {
    return { position: [axle + Math.sign(axle) * 0.2, 0.12, flank], faces: side };
  }
  if (/suspension$/.test(zone)) {
    return { position: [axle, wheelRadius + shape.archRadius + 0.07, flank], faces: side };
  }

  switch (zone) {
    case "front_lights":
      return { position: [halfLength - 0.16, panel + 0.03, lamp], faces: "front" };
    case "rear_lights":
      return {
        position: [-halfLength + 0.1, sill + (belt - sill) * 0.77, lamp],
        faces: "rear",
      };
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
      return { position: [0, sill, flank], faces: side };
    case "exhaust_emissions":
      return { position: [-halfLength, sill + 0.12, lamp], faces: "rear" };
    default:
      return { position: [0, panel, flank], faces: side };
  }
}

/** True when the part is on the side or end of the car away from the camera. */
export function isBehind({ faces }: Anchor, camera: { x: number; z: number }): boolean {
  if (faces === "front") return camera.x < -0.6;
  if (faces === "rear") return camera.x > 0.6;
  if (faces === "offside") return camera.z < -0.4;
  if (faces === "nearside") return camera.z > 0.4;
  return false;
}
