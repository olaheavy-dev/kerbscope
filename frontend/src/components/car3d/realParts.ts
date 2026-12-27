import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Vector3,
  type Object3D,
} from "three";
import { placeOf, type Place } from "./place";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { anchorFor, type Anchor } from "./anchors";
import { MODELS, type Model } from "./shapes";

type PartNames = Pick<Model, "caliper" | "tread">;

/** Turns the model to face our way, and mirrors it so the steering wheel is on the right. */
export const MODEL_TO_CAR = new Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);

interface RealPart {
  materials: readonly string[];
  /** A part each wheel or corner has its own copy of, so the MOT text must say which. */
  atEachCorner?: boolean;
  onEachSide?: boolean;
}

/**
 * Words for a neighbour of the part, or for a reading and not a part. "Brake hose to caliper" is
 * about the hose, so with one of these in the text nothing lights up. The pin still shows it.
 */
const OTHER_PART: Record<"brake" | "tyre" | "suspension" | "headlamp" | "exhaust", RegExp> = {
  brake:
    /\b(?:hoses?|pipes?|cables?|ferrules?|unions?|back ?plates?|shields?|levers?|mountings?|brackets?|sensors?|valves?|cylinders?)\b/,
  tyre: /\b(?:pressure|monitoring|tpms|valves?|sensors?)\b/,
  suspension:
    /\b(?:mountings?|seats?|prescribed|bush(?:es)?|pins?|shackles?|brackets?|links?|arms?)\b/,
  headlamp: /\b(?:washers?|wipers?|cleaning|level(?:l?ing|l?er)|switch(?:es)?|wiring)\b/,
  exhaust:
    /\b(?:emissions?|heat[ -]?shields?|shields?|mounts?|hangers?|rubbers?|clamps?|catalysts?|catalytic|dpf|filters?|springs?|recirculation|valves?|opacity|readings?|analysis|levels?|test|content|concentrations?|limits?|co|hc|monoxide|hydrocarbons?|lambda|smoke|mountings?|brackets?|sensors?)\b/,
};

/**
 * The part of the model an MOT item names, or null. It reads the tester's words, not only the zone:
 * a brake hose is in the brake zone, and lighting up the disc for it would be wrong.
 */
export function realPartFor(zone: string, label: string, parts: PartNames): RealPart | null {
  const text = label.toLowerCase();
  const names = (pattern: RegExp) => pattern.test(text);
  if (/brakes?$/.test(zone)) {
    if (names(OTHER_PART.brake)) return null;
    const materials = [
      ...(names(/\bdis[ck]s?\b/) ? ["Disc", "Disc_Hat"] : []),
      ...(names(/\bpads?\b/) ? ["Pad"] : []),
      ...(names(/\bcallipers?\b|\bcalipers?\b/) ? [parts.caliper] : []),
    ];
    return materials.length > 0 ? { materials, atEachCorner: true } : null;
  }
  if (/tyres?$/.test(zone) && names(/\btyres?\b/) && !names(OTHER_PART.tyre)) {
    return { materials: ["Tyre", parts.tread, "Sidewall"], atEachCorner: true };
  }
  if (/suspension$/.test(zone)) {
    if (names(OTHER_PART.suspension)) return null;
    if (names(/\bsprings?\b/)) return { materials: ["Spring"], atEachCorner: true };
    if (names(/\bshock|\bdampers?\b/)) return { materials: ["Damper"], atEachCorner: true };
    return null;
  }
  if (
    zone === "front_lights" &&
    names(/\bhead ?(?:lamp|light)s?\b/) &&
    !names(OTHER_PART.headlamp)
  ) {
    return { materials: ["Lens", "LED", "Projector", "Lamp_Wall"], atEachCorner: true };
  }
  if (
    zone === "exhaust_emissions" &&
    // No model has a separate front pipe. A front fault must not light the tailpipe.
    placeOf(zone, label).end !== "front" &&
    names(/\bexhaust\b/) &&
    names(
      /\b(?:leak(?:s|ing|age)?|corro(?:ded|sion)|damaged|fractured|insecure|broken|perforated|missing|detached|cracked)\b/,
    ) &&
    !names(OTHER_PART.exhaust)
  ) {
    return { materials: ["Exhaust"] };
  }
  if (zone === "windscreen" && names(/\bwindscreen\b/) && !names(/\bwipers?\b|\bwashers?\b/)) {
    return { materials: ["Windscreen"] };
  }
  if (zone === "mirrors") return { materials: ["Mirror"], onEachSide: true };
  return null;
}

type Fault = { zone: string; label: string; place: Place };

/** Use the same part names for the line, camera target and glow. */
export function pinAnchor(archetype: VehicleArchetype, { zone, label, place }: Fault): Anchor {
  const model = MODELS[archetype];
  const materials = realPartFor(zone, label, model)?.materials;
  const side = place.side === "both" ? null : place.side;
  const sign = side === null ? 0 : side === "offside" ? 1 : -1;
  if (place.end && (materials?.includes("Pad") || materials?.includes(model.caliper))) {
    const [x, y, z] = place.end === "front" ? model.points.frontPad : model.points.rearPad;
    return { position: [x, y, sign * z], faces: side ?? place.end };
  }
  if (model.points.exhaust && materials?.includes("Exhaust")) {
    const [x, y, z] = model.points.exhaust;
    return { position: [x, y, sign * z], faces: "rear" };
  }
  return anchorFor(zone, place, archetype);
}

/** Keep the button clear of the lit parts. For both sides the line still points to the middle. */
export function highlightAnchors(archetype: VehicleArchetype, item: Fault | null): Anchor[] {
  if (!item) return [];
  const { zone, label, place } = item;
  const part = realPartFor(zone, label, MODELS[archetype]);
  if (!place.side || !(part?.onEachSide || (part?.atEachCorner && place.end))) return [];
  if (place.side !== "both") return [pinAnchor(archetype, item)];
  return [
    pinAnchor(archetype, { ...item, place: { ...place, side: "nearside" } }),
    pinAnchor(archetype, { ...item, place: { ...place, side: "offside" } }),
  ];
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
  parts: PartNames,
): BufferGeometry | null {
  const part = realPartFor(zone, label, parts);
  if (!part) return null;
  if (part.atEachCorner && (place.side === null || place.end === null)) return null;
  if (part.onEachSide && place.side === null) return null;

  const sided = part.atEachCorner === true || part.onEachSide === true;
  const points: number[] = [];
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const middle = new Vector3();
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
      corners.forEach(({ x, y, z }) => points.push(x, y, z));
    }
  });
  if (points.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}
