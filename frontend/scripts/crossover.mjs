// Mint's compact SUV is one textured mesh. Work in thousandths of its source units
// with +z towards the nose and +y up. Scale the body and trim together at export.
import { Vector3 } from "three";
import { addTrim } from "./crossover-trim.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const blend = (a, b, t) => a + (b - a) * t;
const ramp = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bell = (x) => Math.exp(-x * x);
const arch = (y, z) => Math.hypot(z - (z > 0 ? 567 : -585.5), y + 212.5);
export const scale = 0.00231;
export const axle = (front) => (front ? 567 : -585.5);

// Weld the texture seams by position, then follow the largest connected component.
// The four other islands are Mint's wheels. The replacement has its own running gear.
function shell(doc, read) {
  const p = doc.meshes[0].primitives[0];
  const xyz = read(p.attributes.POSITION),
    ns = read(p.attributes.NORMAL),
    ids = read(p.indices);
  const nodes = new Map();
  const points = Array.from({ length: xyz.length / 3 }, (_, i) => {
    const point = new Vector3().fromArray(xyz, 3 * i).multiplyScalar(1000);
    const key = point.toArray().join(",");
    if (!nodes.has(key)) nodes.set(key, { point, neighbours: new Set() });
    const v = nodes.get(key);
    v.normal = new Vector3().fromArray(ns, 3 * i).normalize();
    return v;
  });
  const faces = [];
  for (let i = 0; i < ids.length; i += 3) {
    const face = [points[ids[i]], points[ids[i + 1]], points[ids[i + 2]]];
    for (const a of face) for (const b of face) if (a !== b) a.neighbours.add(b);
    faces.push(face);
  }
  const unseen = new Set(nodes.values()),
    islands = [];
  while (unseen.size) {
    const island = new Set([unseen.values().next().value]);
    for (const v of island) {
      unseen.delete(v);
      for (const q of v.neighbours) island.add(q);
    }
    islands.push(island);
  }
  islands.sort((a, b) => b.size - a.size);
  if (islands.length !== 5) throw Error("Expected a body and four wheels");
  const [body] = islands;
  smooth(body);
  return faces.filter(([v]) => body.has(v));
}

// Rebuild the creases continuously across both doors, with a shallow lower scallop.
function shoulder(y, z) {
  const waist = y + 0.052 * z - 66;
  let x = 386.7 - 0.000024 * (y - 8) ** 2 - 0.000019 * z * z - 0.0065 * Math.max(0, waist) ** 2;
  x += 1.18 * bell((waist + 3) / 9) - 0.72 * bell((waist - 13) / 9);
  x +=
    8.2 * ramp(-70, -132, y + 0.02 * z) -
    2.2 * bell((y + 55 + 0.02 * z) / 32) +
    0.9 * bell((y + 115 + 0.02 * z) / 11);
  for (const centre of [axle(true), axle(false)]) {
    const radius = Math.hypot(z - centre, y + 212.5);
    x +=
      ramp(375, 230, radius) * (16 + ramp(150, 0, y) * 2.4) +
      5.5 * bell((z - centre) / 187) * ramp(140, 0, y);
  }
  return x;
}
function bonnet(x, z) {
  const t = (z - 540) / 300;
  return (
    145 -
    21 * t -
    29 * t * t -
    11 * t ** 4 -
    0.000076 * x * x -
    0.00000000057 * x ** 4 +
    2.4 * bell((x - (257 - 0.27 * (z - 530))) / 24) -
    1.45 * bell((x - (220 - 0.25 * (z - 530))) / 27)
  );
}
function smooth(body) {
  // Avoid smoothing across wheel wells, glass edges or the lamp housings.
  for (const v of body) {
    const { x, y, z } = v.point;
    let weight = ramp(341, 303, y) * ramp(-215, -150, y);
    if (y > 114 && z < 430 && z > -850) weight *= ramp(111, 170, y) * 0.19;
    if (z > 680 && y < 74) weight *= 0.22;
    if (z < -700 && y > 65) weight *= 0.27;
    v.weight = Math.abs(x) > 254 && arch(y, z) < 207 ? 0 : weight;
  }
  // Update neighbours simultaneously so the result is independent of traversal order.
  for (let pass = 0; pass < 8; pass++) {
    for (const v of body) {
      const avg = v.normal.clone(),
        centre = new Vector3();
      let count = 0;
      for (const q of v.neighbours) {
        const d = v.normal.dot(q.normal);
        if (d > (pass < 3 ? 0.63 : 0.61)) avg.add(q.normal);
        if (d > 0.47) {
          centre.add(q.point);
          count++;
        }
      }
      v.nextNormal = v.normal
        .clone()
        .lerp(avg.normalize(), pass < 3 ? 0.59 : 0.64 * v.weight)
        .normalize();
      v.next = v.point.clone();
      if (pass >= 3 && count) {
        const offset = centre.divideScalar(count).sub(v.point).dot(v.normal);
        v.next.addScaledVector(v.normal, clamp(0.42 * offset, -1.3, 1.3) * v.weight);
      }
    }
    for (const v of body) {
      v.point = v.next;
      v.normal = v.nextNormal;
    }
  }
  for (const { point, normal } of body) {
    const x = Math.abs(point.x),
      sign = Math.sign(point.x),
      { y, z } = point;
    let side =
      ramp(320, 369, x) *
      ramp(150, 102, y) *
      ramp(-190, -123, y) *
      ramp(745, 430, z) *
      ramp(-775, -530, z) *
      ramp(185, 251, arch(y, z));
    if (z > 335) side *= ramp(145, 0, y) * 0.92 + 0.08;
    if (z < -515) side *= ramp(148, 32, y);
    if (side > 0) {
      const dy = 2 * (shoulder(y + 0.25, z) - shoulder(y - 0.25, z)),
        dz = 2 * (shoulder(y, z + 0.25) - shoulder(y, z - 0.25));
      point.x = sign * blend(x, shoulder(y, z), side);
      normal.lerp(new Vector3(sign, -dy, -dz).normalize(), side).normalize();
    }
    const hood = ramp(445, 557, z) * ramp(880, 763, z) * ramp(345, 201, x) * ramp(56, 110, y);
    if (hood > 0) {
      const dx = 2 * (bonnet(x + 0.25, z) - bonnet(x - 0.25, z)),
        dz = 2 * (bonnet(x, z + 0.25) - bonnet(x, z - 0.25));
      point.y = blend(y, bonnet(x, z), hood);
      normal.lerp(new Vector3(-sign * dx, 1, -dz).normalize(), hood).normalize();
    }
  }
}

// Cut the original painted windows out. Each plane bounds one side of the
// opening. Keep the outside pieces and optionally colour the inside.
function subtract(face, planes, inside) {
  if (planes.some((plane) => face.every((v) => plane(v.point) < 0))) return [face];
  let polygon = face;
  const outside = [];
  for (const plane of planes) {
    const keep = [],
      cut = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i],
        b = polygon[(i + 1) % polygon.length];
      const u = plane(a.point),
        v = plane(b.point);
      (u >= 0 ? cut : keep).push(a);
      if (u < 0 !== v < 0) {
        const t = u / (u - v),
          edge = {
            point: a.point.clone().lerp(b.point, t),
            normal: a.normal.clone().lerp(b.normal, t).normalize(),
          };
        cut.push(edge);
        keep.push(edge);
      }
    }
    if (!cut.length) return [face];
    for (let i = 2; i < keep.length; i++) outside.push([keep[0], keep[i - 1], keep[i]]);
    polygon = cut;
  }
  if (inside) {
    for (let i = 2; i < polygon.length; i++) inside([polygon[0], polygon[i - 1], polygon[i]]);
  }
  return outside;
}
const openings = [
  [
    (p) => p.z - 110,
    (p) => p.y - 146,
    (p) => 315 - p.y,
    (p) => Math.min(315, 366 - 0.36 * p.y) - Math.abs(p.x),
  ],
  [(p) => -p.z - 650, (p) => p.y - 187, (p) => 282 - p.y, (p) => 410 - 0.7 * p.y - Math.abs(p.x)],
  ...[1, -1].map((sign) => [
    (p) => sign * p.x - 263,
    (p) => p.y - 148 + 0.045 * p.z,
    (p) => p.y - 101 + 0.166 * p.z,
    (p) => 310 - p.y,
    (p) => 364 - 0.69 * p.z - p.y,
    (p) => 445 + 0.356 * p.z - p.y,
    (p) => p.z + 575,
    (p) => 302 - p.z,
  ]),
];
// Split triangles at the trim edges so paint never spills across a lamp or wheel arch.
const trim = [
  ["Seal", [(p) => p.y - 339, (p) => Math.abs(p.x) - 195]],
  ["Mirror", [(p) => p.y - 143, (p) => Math.abs(p.x) - 370, (p) => 260 - p.z, (p) => p.z - 218]],
  [
    "Tail",
    [
      (p) => -p.z - 745,
      (p) => 145 - p.y,
      (p) => p.y - 77,
      (p) => -p.z - 750 - Math.max(0, 105 - p.y) * 1.45,
    ],
  ],
  [
    "Intake",
    [(p) => p.z - 840, (p) => -119 - p.y, (p) => 205 - 0.65 * (p.y + 119) - Math.abs(p.x)],
  ],
  ["Cladding", [(p) => 235 - arch(p.y, p.z), (p) => Math.abs(p.x) - 230]],
  [
    "Cladding",
    [(p) => -143 - 0.022 * p.z - p.y - 23 * ramp(520, 840, p.z) - 15 * ramp(-520, -840, p.z)],
  ],
];

export function crossover(doc, read) {
  const parts = new Map();
  function part(name) {
    if (!parts.has(name))
      parts.set(name, { name, position: [], normal: [], indices: [], vertices: new Map() });
    return parts.get(name);
  }
  function emit(name, face) {
    const group = part(name);
    for (const v of face) {
      if (!group.vertices.has(v)) {
        group.vertices.set(v, group.position.length / 3);
        group.position.push(...v.point.toArray());
        group.normal.push(...v.normal.toArray());
      }
      group.indices.push(group.vertices.get(v));
    }
  }
  for (const face of shell(doc, read)) {
    let pieces = [face];
    if (face.some((v) => v.point.y >= 130) && face.some((v) => v.point.y < 325)) {
      for (const planes of openings) pieces = pieces.flatMap((tri) => subtract(tri, planes));
    }
    for (const [name, planes] of trim) {
      pieces = pieces.flatMap((tri) => subtract(tri, planes, (inside) => emit(name, inside)));
    }
    for (const tri of pieces) emit("Paint_Pearl", tri);
  }
  // Tessellate the curved trim here, leaving only plain indexed meshes for the browser.
  function patch(name, uCount, vCount, surface, axis = "z", direction = 1) {
    const grid = [];
    for (let j = 0; j <= vCount; j++) {
      for (let i = 0; i <= uCount; i++) {
        const point = new Vector3(...surface(i / uCount, j / vCount));
        grid.push({ point, normal: new Vector3() });
      }
    }
    function triangle(a, b, c) {
      const n = b.point.clone().sub(a.point).cross(c.point.clone().sub(a.point));
      if (n.lengthSq() < 1e-10) return;
      if (direction * n[axis] < 0) {
        n.negate();
        [b, c] = [c, b];
      }
      for (const v of [a, b, c]) v.normal.add(n);
      emit(name, [a, b, c]);
    }
    for (let j = 0; j < vCount; j++)
      for (let i = 0; i < uCount; i++) {
        const a = j * (uCount + 1) + i,
          b = a + uCount + 1;
        triangle(grid[a], grid[a + 1], grid[b]);
        triangle(grid[b], grid[a + 1], grid[b + 1]);
      }
  }
  addTrim(patch, shoulder);
  return Array.from(parts.values(), ({ name, indices, position, normal, vertices }) => {
    for (const [v, i] of vertices) v.normal.normalize().toArray(normal, 3 * i);
    return {
      name,
      indices: Uint16Array.from(indices),
      position: Float32Array.from(position, (x, i) => (x + (i % 3 === 1 ? 379 : 0)) * scale),
      normal: Float32Array.from(normal),
    };
  });
}
