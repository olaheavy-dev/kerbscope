import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

/**
 * An unbranded hatchback drawn from formulas, in metres. x points to the nose, y up and z to the
 * driver's side (UK right), so the nearside is negative z. No model file is downloaded.
 */
export const AXLES = { front: 1.27, rear: -1.25, height: 0.315, track: 0.755 } as const;
const HALF_LENGTH = 2.02;
const HALF_WIDTH = 0.87;
const ARCH_RADIUS = 0.375;

type Knot = readonly [at: number, value: number];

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
const cabinRing = halfRing(4.6);

const SHOULDER: readonly Knot[] = [
  [-2.02, 0.9],
  [-1.85, 0.95],
  [-1.2, 0.955],
  [0, 0.925],
  [0.95, 0.91],
  [1.45, 0.865],
  [1.8, 0.805],
  [2.02, 0.74],
];

function underside(x: number): number {
  const sill = curve(
    [
      [-2.02, 0.33],
      [-1.7, 0.24],
      [0, 0.2],
      [1.7, 0.21],
      [2.02, 0.25],
    ],
    x,
  );
  const reach = [AXLES.front, AXLES.rear].map((axle) => ARCH_RADIUS ** 2 - (x - axle) ** 2);
  const inside = Math.max(...reach);
  return inside > 0 ? Math.max(sill, AXLES.height + Math.sqrt(inside)) : sill;
}

/** A point on the lower body: q runs from nose to tail, v from the sill up to the shoulder. */
function bodyPoint(q: number, v: number, side: number): Vector3 {
  const [px, pz] = bodyRing(q);
  const x = px * HALF_LENGTH;
  const low = underside(x);
  const high = curve(SHOULDER, x);
  const y = low + (high - low) * v;
  const height = (y - 0.2) / 0.75;
  const roundTop = v > 0.86 ? 1 - Math.sqrt(1 - ((v - 0.86) / 0.14) ** 2) : 0;
  const tuck = 0.05 * Math.max(0, 0.35 - height) + 0.03 * Math.max(0, height - 0.55);
  const inset = tuck + roundTop * 0.075 - 0.012 * Math.exp(-(((height - 0.62) / 0.07) ** 2));
  const lean = x > 0 ? 0.045 * height ** 2 : 0.03 * height ** 3;
  return new Vector3(
    x * (1 - inset / HALF_LENGTH - lean),
    y,
    side * pz * HALF_WIDTH * (1 - inset / HALF_WIDTH),
  );
}

/** A point on the cabin: k runs from the window line up to the edge of the roof. */
function cabinPoint(q: number, k: number, side: number): Vector3 {
  const [px, pz] = cabinRing(q);
  const front = 1.06 - 0.86 * k ** 0.94;
  const rear = -1.93 + 0.36 * k ** 1.5;
  const roundTop = k > 0.88 ? 1 - Math.sqrt(1 - ((k - 0.88) / 0.12) ** 2) : 0;
  const halfWidth = 0.795 - 0.185 * k ** 1.25 - roundTop * 0.07;
  const middle = (front + rear) / 2;
  const x = middle + px * ((front - rear) / 2 - roundTop * 0.07);
  return new Vector3(x, 0.87 + 0.565 * k, side * pz * halfWidth);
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
  surface: (q: number, v: number, side: number) => Vector3,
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

export function buildHatchback(): CarPart[] {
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

    const glass = (
      key: string,
      q: readonly [number, number],
      low: readonly [number, number],
      high: readonly [number, number],
    ) => add(`${key}-${name}`, "glass", panel(cabinPoint, side, q, low, high, 0.006));
    glass("windscreen", [0, 0.158], [0.1, 0.1], [0.89, 0.87]);
    glass("front-window", [0.222, 0.452], [0.17, 0.17], [0.8, 0.86]);
    glass("rear-window", [0.468, 0.7], [0.17, 0.24], [0.86, 0.78]);
    glass("rear-screen", [0.862, 1], [0.32, 0.28], [0.84, 0.87]);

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
    for (const [key, q] of [
      ["door-front", 0.348],
      ["door-middle", 0.5],
      ["door-rear", 0.652],
    ] as const) {
      onBody(key, "seam", [q, q + 0.0016], [0.08, 0.08], [0.93, 0.93], 0.002);
    }
    onBody("side-crease", "seam", [0.36, 0.648], [0.36, 0.42], [0.365, 0.425], 0.002);
    onBody("sill", "trim", [0.336, 0.668], [0.01, 0.01], [0.1, 0.1], 0.004);
    onBody("handle-front", "trim", [0.452, 0.484], [0.76, 0.76], [0.79, 0.79], 0.016);
    onBody("handle-rear", "trim", [0.604, 0.636], [0.76, 0.76], [0.79, 0.79], 0.016);
  }
  return parts;
}
