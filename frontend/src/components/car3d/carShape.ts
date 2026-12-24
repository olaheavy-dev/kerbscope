import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";
import { CAR_SHAPES, type CarShape, type Knot } from "./shapes";

/**
 * Unbranded cars drawn from formulas, in metres. x points to the nose, y up and z to the
 * driver's side (UK right), so the nearside is negative z. No model file is downloaded.
 */

function curve(knots: readonly Knot[], at: number): number {
  const last = knots.length - 1;
  if (at <= knots[0]![0]) return knots[0]![1];
  if (at >= knots[last]![0]) return knots[last]![1];
  const i = knots.findIndex(([x]) => x > at) - 1;
  const [x0, y0] = knots[i]!;
  const [x1, y1] = knots[i + 1]!;
  const before = knots[Math.max(0, i - 1)]!;
  const after = knots[Math.min(last, i + 2)]!;
  const span = x1 - x0;
  const m0 = ((y1 - before[1]) / (x1 - before[0])) * span;
  const m1 = ((after[1] - y0) / (after[0] - x0)) * span;
  const t = (at - x0) / span;
  return (
    (2 * t ** 3 - 3 * t ** 2 + 1) * y0 +
    (t ** 3 - 2 * t ** 2 + t) * m0 +
    (-2 * t ** 3 + 3 * t ** 2) * y1 +
    (t ** 3 - t ** 2) * m1
  );
}

/** Half of a rounded rectangle seen from above, from the front centre round to the rear centre. */
function halfRing(power: number): (q: number) => [number, number] {
  const points: [number, number][] = [];
  const steps = 3000;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI;
    const c = Math.cos(angle);
    points.push([Math.sign(c) * Math.abs(c) ** (2 / power), Math.sin(angle) ** (2 / power)]);
  }
  const lengths = [0];
  for (let i = 1; i <= steps; i += 1) {
    const [x0, z0] = points[i - 1]!;
    const [x1, z1] = points[i]!;
    lengths.push(lengths[i - 1]! + Math.hypot((x1 - x0) * 2.3, z1 - z0));
  }
  const total = lengths[steps]!;
  return (q) => {
    const target = Math.min(1, Math.max(0, q)) * total;
    let low = 0;
    let high = steps;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (lengths[middle]! < target) low = middle;
      else high = middle;
    }
    const share = (target - lengths[low]!) / Math.max(1e-9, lengths[high]! - lengths[low]!);
    const [x0, z0] = points[low]!;
    const [x1, z1] = points[high]!;
    return [x0 + (x1 - x0) * share, z0 + (z1 - z0) * share];
  };
}

const bodyRing = halfRing(5.5);

/** How far round the body a point on the side is, given its distance along the car. */
function aroundAt(x: number, halfLength: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2;
    if (bodyRing(middle)[0] * halfLength > x) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function underside(shape: CarShape, x: number): number {
  const { archRadius, frontAxle, halfLength, rearAxle, sill, wheelRadius } = shape;
  const edge = curve(
    [
      [-halfLength, sill + 0.13],
      [-halfLength + 0.32, sill + 0.04],
      [0, sill],
      [halfLength - 0.32, sill + 0.01],
      [halfLength, sill + 0.05],
    ],
    x,
  );
  const inside = Math.max(
    ...[frontAxle, rearAxle].map((axle) => archRadius ** 2 - (x - axle) ** 2),
  );
  return inside > 0 ? Math.max(edge, wheelRadius + Math.sqrt(inside)) : edge;
}

/** Round the car and up it, on the nearside (-1) or offside (1). */
type Skin = (around: number, up: number, side: number) => Vector3;

/** The lower body: from nose to tail, and from the sill up to the shoulder. */
function bodySkin(shape: CarShape): Skin {
  const { belt, halfLength, halfWidth, shoulder, sill } = shape;
  return (q, v, side) => {
    const [px, pz] = bodyRing(q);
    const x = px * halfLength;
    const low = underside(shape, x);
    const y = low + (curve(shoulder, x) - low) * v;
    const height = (y - sill) / (belt - sill);
    const roundTop = v > 0.86 ? 1 - Math.sqrt(1 - ((v - 0.86) / 0.14) ** 2) : 0;
    const tuck = 0.05 * Math.max(0, 0.35 - height) + 0.03 * Math.max(0, height - 0.55);
    const inset = tuck + roundTop * 0.075 - 0.012 * Math.exp(-(((height - 0.62) / 0.07) ** 2));
    const lean = x > 0 ? 0.045 * height ** 2 : 0.03 * height ** 3;
    return new Vector3(
      x * (1 - inset / halfLength - lean),
      y,
      side * pz * halfWidth * (1 - inset / halfWidth),
    );
  };
}

/** The cabin: from the window line up to the edge of the roof. */
function cabinSkin({ cabin }: CarShape): Skin {
  const ring = halfRing(cabin.corner);
  return (q, k, side) => {
    const [px, pz] = ring(q);
    const front = cabin.front[0] + (cabin.front[1] - cabin.front[0]) * k ** 0.94;
    const rear = cabin.rear[0] + (cabin.rear[1] - cabin.rear[0]) * k ** cabin.rearCurve;
    const roundTop = k > 0.88 ? 1 - Math.sqrt(1 - ((k - 0.88) / 0.12) ** 2) : 0;
    const [wide, narrow] = cabin.halfWidth;
    const halfWidth = wide + (narrow - wide) * k ** 1.25 - roundTop * 0.07;
    const x = (front + rear) / 2 + px * ((front - rear) / 2 - roundTop * 0.07);
    return new Vector3(x, cabin.base + cabin.height * k, side * pz * halfWidth);
  };
}

type Surface = (a: number, b: number) => Vector3;

function grid(surface: Surface, columns: number, rows: number, flip: boolean): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= columns; i += 1) {
    for (let j = 0; j <= rows; j += 1) {
      const point = surface(i / columns, j / rows);
      positions.push(point.x, point.y, point.z);
    }
  }
  const width = rows + 1;
  for (let i = 0; i < columns; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const a = i * width + j;
      const quad = [a, a + width, a + 1, a + 1, a + width, a + width + 1];
      if (flip) quad.reverse();
      index.push(...quad);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A lid across the car that closes a ring, with a gentle crown. */
function lid(edge: (q: number, side: number) => Vector3, crown: number): BufferGeometry {
  const nose = edge(0, -1).x;
  const tail = edge(1, -1).x;
  return grid(
    (a, b) => {
      const near = edge(a, -1);
      const across = b * 2 - 1;
      // The crown fades to nothing at the nose and tail, so the lid meets the edge with no step.
      const fromEnd = Math.min(1, Math.max(0, Math.min(nose - near.x, near.x - tail) / 0.6));
      const end = fromEnd * fromEnd * (3 - 2 * fromEnd);
      return new Vector3(
        near.x,
        near.y + crown * (1 - across ** 2) * end,
        Math.abs(near.z) * across,
      );
    },
    160,
    16,
    true,
  );
}

const SIDES = [-1, 1] as const;

export type PartMaterial =
  | "paint"
  | "glass"
  | "trim"
  | "lamp"
  | "lamp-glow"
  | "tail"
  | "plate-white"
  | "plate-yellow"
  | "seam";

export interface CarPart {
  key: string;
  material: PartMaterial;
  geometry: BufferGeometry;
}

/** A panel that hugs the body or cabin, lifted slightly so it does not flicker against it. */
function panel(
  surface: Skin,
  side: number,
  [q0, q1]: readonly [number, number],
  [low0, low1]: readonly [number, number],
  [high0, high1]: readonly [number, number],
  lift: number,
): BufferGeometry {
  return grid(
    (a, b) => {
      const q = q0 + (q1 - q0) * a;
      const low = low0 + (low1 - low0) * a;
      const high = high0 + (high1 - high0) * a;
      const v = low + (high - low) * b;
      const point = surface(q, v, side);
      const along = surface(q + 0.002, v, side).sub(surface(q - 0.002, v, side));
      const up = surface(q, v + 0.004, side).sub(surface(q, v - 0.004, side));
      const normal = up.cross(along).normalize();
      if (normal.x * (point.x + 0.2) + normal.z * point.z * 3 < 0) normal.negate();
      return point.addScaledVector(normal, lift);
    },
    28,
    10,
    side > 0,
  );
}

export function buildCar(archetype: VehicleArchetype): CarPart[] {
  const shape = CAR_SHAPES[archetype];
  const { archRadius, doors, frontAxle, halfLength, rearAxle } = shape;
  const bodyPoint = bodySkin(shape);
  const cabinPoint = cabinSkin(shape);
  const at = (x: number) => aroundAt(x, halfLength);
  /** How far round the cabin a point is at height k, given its distance along the car. */
  const aroundCabin = (x: number, k: number) => {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i += 1) {
      const middle = (low + high) / 2;
      if (cabinPoint(middle, k, 1).x > x) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  const parts: CarPart[] = [];
  const add = (key: string, material: PartMaterial, geometry: BufferGeometry) =>
    parts.push({ key, material, geometry });

  add(
    "bonnet",
    "paint",
    lid((q, side) => bodyPoint(q, 1, side), 0.05),
  );
  add(
    "roof",
    "paint",
    lid((q, side) => cabinPoint(q, 1, side), 0.035),
  );

  for (const side of SIDES) {
    const name = side < 0 ? "nearside" : "offside";
    const flip = side > 0;
    add(
      `body-${name}`,
      "paint",
      grid((a, b) => bodyPoint(a, b, side), 420, 26, flip),
    );
    add(
      `cabin-${name}`,
      "paint",
      grid((a, b) => cabinPoint(a, b, side), 140, 26, flip),
    );

    for (const { key, around, low, high, upright } of shape.windows) {
      const [front, rear] = [0, 1].map((end) => {
        const q = around[end]!;
        if (!upright?.[end]) return () => q;
        const { x } = cabinPoint(q, 0.5, side);
        return (k: number) => aroundCabin(x, k);
      }) as [(k: number) => number, (k: number) => number];
      const glass: Skin = (t, k) => cabinPoint(front(k) + (rear(k) - front(k)) * t, k, side);
      add(`${key}-${name}`, "glass", panel(glass, side, [0, 1], low, high, 0.006));
    }

    const onBody = (
      key: string,
      material: PartMaterial,
      q: readonly [number, number],
      low: readonly [number, number],
      high: readonly [number, number],
      lift = 0.005,
    ) => add(`${key}-${name}`, material, panel(bodyPoint, side, q, low, high, lift));
    onBody("grille", "trim", [0, 0.078], [0.6, 0.62], [0.74, 0.74]);
    onBody("intake", "trim", [0, 0.1], [0.08, 0.12], [0.34, 0.31]);
    onBody("bonnet-line", "seam", [0, 0.3], [0.885, 0.93], [0.893, 0.938], 0.002);
    onBody("headlamp", "lamp", [0.09, 0.18], [0.63, 0.75], [0.79, 0.83], 0.007);
    onBody("lamp-strip", "lamp-glow", [0.098, 0.172], [0.745, 0.79], [0.775, 0.815], 0.011);
    onBody("fog-lamp", "lamp", [0.108, 0.136], [0.17, 0.19], [0.29, 0.3], 0.007);
    onBody("tail-lamp", "tail", [0.84, 0.935], [0.7, 0.6], [0.86, 0.84], 0.007);
    onBody("rear-bumper", "trim", [0.88, 1], [0.05, 0.05], [0.24, 0.24]);
    onBody("front-plate", "plate-white", [0, 0.047], [0.4, 0.4], [0.56, 0.56], 0.014);
    onBody("rear-plate", "plate-yellow", [0.953, 1], [0.4, 0.4], [0.56, 0.56], 0.014);
    doors.forEach((x, index) => {
      const q = at(x);
      onBody(`door-${index + 1}`, "seam", [q, q + 0.0016], [0.08, 0.08], [0.93, 0.93], 0.002);
      if (index === 0) return;
      const handle = [at(x + 0.28), at(x + 0.09)] as const;
      onBody(`handle-${index}`, "trim", handle, [0.76, 0.76], [0.79, 0.79], 0.016);
    });
    for (const [x, top] of shape.tallDoors ?? []) {
      // The same line carried straight on up the cabin.
      const line = grid(
        (a, b) => {
          const k = 0.08 + (top - 0.08) * b;
          const point = cabinPoint(aroundCabin(x, k) + a * 0.0016, k, side);
          return point.setZ(point.z + side * 0.003);
        },
        2,
        24,
        flip,
      );
      add(`tall-door-${x}-${name}`, "seam", line);
    }
    const crease = [at(doors[0]! - 0.05), at(doors[doors.length - 1]! + 0.02)] as const;
    onBody("side-crease", "seam", crease, [0.36, 0.42], [0.365, 0.425], 0.002);
    const sill = [at(frontAxle - archRadius + 0.05), at(rearAxle + archRadius - 0.09)] as const;
    onBody("sill", "trim", sill, [0.01, 0.01], [0.1, 0.1], 0.004);
  }
  return parts;
}
