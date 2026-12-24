import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Vector3,
  type Object3D,
} from "three";
import type { Place } from "./place";

/** Turns the model to face our way, and mirrors it so the steering wheel is on the right. */
export const MODEL_TO_CAR = new Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);

interface RealPart {
  materials: readonly string[];
  /** A part each wheel or corner has its own copy of, so the MOT text must say which. */
  atEachCorner?: boolean;
  onEachSide?: boolean;
  /** Glass on all sides is one part in the model. This picks the end by the way it faces. */
  faces?: 1 | -1;
}

/**
 * The part of the model an MOT item names, or null. It reads the tester's words, not only the zone:
 * a brake hose is in the brake zone, and lighting up the disc for it would be wrong.
 */
export function realPartFor(zone: string, label: string): RealPart | null {
  const text = label.toLowerCase();
  const names = (pattern: RegExp) => pattern.test(text);
  if (/brakes?$/.test(zone)) {
    const materials = [
      ...(names(/\bdis[ck]s?\b/) ? ["Disc", "Disc_Hat"] : []),
      ...(names(/\bpads?\b/) ? ["Pad"] : []),
      ...(names(/\bcallipers?\b|\bcalipers?\b/) ? ["Caliper_Red"] : []),
    ];
    return materials.length > 0 ? { materials, atEachCorner: true } : null;
  }
  if (/tyres?$/.test(zone) && names(/\btyres?\b/)) {
    return { materials: ["Tyre", "Tread_Sport", "Sidewall"], atEachCorner: true };
  }
  if (/suspension$/.test(zone)) {
    if (names(/\bsprings?\b/)) return { materials: ["Spring"], atEachCorner: true };
    if (names(/\bshock|\bdampers?\b/)) return { materials: ["Damper"], atEachCorner: true };
    return null;
  }
  if (zone === "front_lights" && names(/\bhead ?(?:lamp|light)s?\b/)) {
    return { materials: ["Lens", "LED", "Projector", "Lamp_Wall"], atEachCorner: true };
  }
  if (zone === "exhaust_emissions" && names(/\bexhaust\b/)) return { materials: ["Exhaust"] };
  if (zone === "windscreen" && names(/\bwindscreen\b/) && !names(/\bwipers?\b|\bwashers?\b/)) {
    return { materials: ["Glass"], faces: 1 };
  }
  if (zone === "mirrors") return { materials: ["Mirror"], onEachSide: true };
  return null;
}

/**
 * Copies just the triangles of the part the item names, in the car's own measurements. Returns null
 * when the MOT text leaves out a side or an end we would need, so the car never adds a detail.
 */
export function partGeometry(
  model: Object3D,
  zone: string,
  label: string,
  place: Place,
): BufferGeometry | null {
  const part = realPartFor(zone, label);
  if (!part) return null;
  if (part.atEachCorner && (place.side === null || place.end === null)) return null;
  if (part.onEachSide && place.side === null) return null;

  const sided = part.atEachCorner === true || part.onEachSide === true;
  const points: number[] = [];
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const middle = new Vector3();
  const facing = new Vector3();
  model.updateMatrixWorld(true);
  const toModel = model.matrixWorld.clone().invert();
  model.traverse((object) => {
    if (!(object instanceof Mesh) || !part.materials.includes(object.material.name)) return;
    const geometry = object.geometry as BufferGeometry;
    const position = geometry.getAttribute("position");
    const index = geometry.getIndex();
    const toCar = MODEL_TO_CAR.clone().multiply(toModel).multiply(object.matrixWorld);
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      corners.forEach((corner, n) => {
        corner.fromBufferAttribute(position, index ? index.getX(i + n) : i + n).applyMatrix4(toCar);
      });
      middle.copy(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3);
      if (part.atEachCorner && middle.x > 0 !== (place.end === "front")) continue;
      if (sided && place.side !== "both" && middle.z > 0 !== (place.side === "offside")) continue;
      if (part.faces) {
        facing.subVectors(corners[1], corners[0]).cross(middle.clone().sub(corners[0])).normalize();
        if (Math.abs(facing.x) < 0.3 || middle.x * part.faces < 0) continue;
      }
      corners.forEach(({ x, y, z }) => points.push(x, y, z));
    }
  });
  if (points.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}
