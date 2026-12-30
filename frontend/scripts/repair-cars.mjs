// Repairs small faults in three of the 3D models (#463, #471). Run from frontend, after the two prepare scripts:
//   node scripts/repair-cars.mjs [hatchback] [suv] [van]
// It changes those files in src/assets/vehicles/3d. It takes only an unrepaired file, so a second run stops with a
// message. Look at each car from all sides afterwards.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CapsuleGeometry, Vector3 } from "three";
import { carFile } from "./car-file.mjs";

const FOLDER = join(import.meta.dirname, "../src/assets/vehicles/3d");
const clamp = (value) => Math.max(0, Math.min(1, value));

/** Each part as points, directions and triangles. */
function read(file) {
  const end = 20 + file.readUInt32LE(12);
  const doc = JSON.parse(file.toString("utf8", 20, end));
  const values = (index) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = doc.accessors[index];
    const view = doc.bufferViews[bufferView];
    const [size, get] = {
      5120: [1, (at) => Math.max(-1, file.readInt8(at) / 127)],
      5122: [2, (at) => Math.max(-1, file.readInt16LE(at) / 32767)],
      5123: [2, (at) => file.readUInt16LE(at)],
    }[componentType];
    const width = type === "VEC3" ? 3 : 1;
    const start = end + 8 + (view.byteOffset ?? 0) + byteOffset;
    const stride = view.byteStride ?? size * width;
    return Array.from({ length: count * width }, (_, i) =>
      get(start + Math.floor(i / width) * stride + (i % width) * size),
    );
  };
  const parts = doc.meshes.map((mesh) =>
    mesh.primitives.map(({ attributes, indices, material }) => ({
      name: doc.materials[material].name,
      material,
      // The three metre range of the file writer. The two files that have moved points use metres.
      points: values(attributes.POSITION).map((value) => value * 3),
      normals: values(attributes.NORMAL),
      indices: values(indices),
    })),
  );
  return { doc, parts };
}

function write({ doc, parts }) {
  const { asset, scenes, scene, nodes } = doc;
  const file = carFile(asset, scenes, scene, nodes);
  file.doc.materials = doc.materials;
  file.doc.meshes = doc.meshes.map((mesh, i) => ({
    ...mesh,
    primitives: parts[i].map(({ points, normals, indices, material }) => {
      // Two corners with the same place and direction in the file are one. That saves more than the repairs add.
      const first = new Map();
      const places = [];
      const same = Array.from({ length: points.length / 3 }, (_, k) => {
        const at = points.slice(k * 3, k * 3 + 3).map((value) => Math.round((value * 32767) / 3));
        const to = normals.slice(k * 3, k * 3 + 3).map((value) => Math.round(value * 127));
        const key = [...at, ...to].join();
        if (!first.has(key)) first.set(key, k);
        places.push(at.join());
        return first.get(key);
      });
      const kept = [];
      for (let k = 0; k < indices.length; k += 3) {
        const corners = indices.slice(k, k + 3).map((corner) => same[corner]);
        // A triangle with two corners in one place has no surface.
        if (new Set(corners.map((corner) => places[corner])).size === 3) kept.push(...corners);
      }
      return { ...file.pack(kept, points, normals), material };
    }),
  }));
  return file.finish();
}

/** How much a place belongs to a round area, on both sides of the car: 1 in the middle and 0 at the edge. */
const ball = (along, height, out, size) => (place) =>
  clamp(2 - (2 * Math.hypot(place.z - along, place.y - height, Math.abs(place.x) - out)) / size);

/**
 * Makes a dent or a torn edge smooth: each point in the area moves to the middle of its neighbours, again and again,
 * and the points round the area hold it in place.
 */
function smooth({ points, normals, indices }, near, times) {
  const spots = new Map();
  const places = [];
  const which = Array.from({ length: points.length / 3 }, (_, i) => {
    const at = new Vector3().fromArray(points, i * 3);
    const key = at
      .toArray()
      .map((value) => Math.round(value * 2000))
      .join();
    if (!spots.has(key)) spots.set(key, places.push(at) - 1);
    return spots.get(key);
  });
  const beside = places.map(() => new Set());
  for (let i = 0; i < indices.length; i += 3) {
    const corners = [0, 1, 2].map((k) => which[indices[i + k]]);
    for (const a of corners) for (const b of corners) if (a !== b) beside[a].add(b);
  }
  const inside = places
    .map((place, i) => [i, near(place)])
    .filter(([i, share]) => share > 0 && beside[i].size > 0);
  const spread = (values) => {
    for (let time = 0; time < times; time += 1) {
      const next = inside.map(([i, share]) => {
        const middle = new Vector3();
        for (const other of beside[i]) middle.add(values[other]);
        return values[i].clone().lerp(middle.divideScalar(beside[i].size), share);
      });
      inside.forEach(([i], k) => values[i].copy(next[k]));
    }
  };
  const fresh = places.map(() => new Vector3());
  spread(places);
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => which[indices[i + k]]);
    const face = places[b].clone().sub(places[a]).cross(places[c].clone().sub(places[a]));
    for (const corner of [a, b, c]) fresh[corner].add(face);
  }
  for (const one of fresh) one.normalize();
  const share = new Map(inside);
  which.forEach((spot, i) => {
    if (!share.has(spot)) return;
    places[spot].toArray(points, i * 3);
    new Vector3()
      .fromArray(normals, i * 3)
      .lerp(fresh[spot], Math.min(1, share.get(spot) * 4))
      .normalize()
      .toArray(normals, i * 3);
  });
}

/**
 * Works out again how an area takes the light, from its own triangles. The shape stays. At a place where two surfaces
 * meet at more than 37 degrees, each keeps its own direction, so there is an edge and not a dark smear.
 */
function relight(part, near) {
  const corner = (i) => new Vector3().fromArray(part.points, i * 3);
  const keyOf = (at) =>
    at
      .toArray()
      .map((value) => Math.round(value * 2000))
      .join();
  const round = new Map();
  const faces = [];
  for (let i = 0; i < part.indices.length; i += 3) {
    const corners = part.indices.slice(i, i + 3);
    const [a, b, c] = corners.map(corner);
    const large = b.sub(a).cross(c.sub(a));
    const face = { corners, large, way: large.clone().normalize() };
    faces.push(face);
    for (const one of corners) {
      const key = keyOf(corner(one));
      if (!round.has(key)) round.set(key, []);
      round.get(key).push(face);
    }
  }
  const next = { points: [], normals: [], indices: [] };
  for (const { corners, way } of faces)
    for (const one of corners) {
      const at = corner(one);
      const normal = new Vector3().fromArray(part.normals, one * 3);
      const share = near(at);
      if (share > 0) {
        const fresh = new Vector3();
        for (const other of round.get(keyOf(at)))
          if (other.way.dot(way) > 0.8) fresh.add(other.large);
        normal.lerp(fresh.normalize(), share).normalize();
      }
      next.indices.push(next.points.length / 3);
      next.points.push(...at.toArray());
      next.normals.push(...normal.toArray());
    }
  Object.assign(part, next);
}

/** Moves the triangles whose middle is in an area from one part to another. */
function move(from, to, within) {
  const kept = [];
  const start = to.points.length / 3;
  for (let i = 0; i < from.indices.length; i += 3) {
    const corners = from.indices.slice(i, i + 3);
    const middle = new Vector3();
    for (const corner of corners) middle.add(new Vector3().fromArray(from.points, corner * 3));
    if (within(middle.divideScalar(3))) to.indices.push(...corners.map((corner) => corner + start));
    else kept.push(...corners);
  }
  from.indices = kept;
  to.points.push(...from.points);
  to.normals.push(...from.normals);
}

const REPAIRS = {
  // The inside of the wings had no colour in the file, which means white. It showed as slivers round the wheels.
  hatchback({ doc }) {
    const skin = doc.materials.find(({ name }) => name === "Skin");
    skin.pbrMetallicRoughness = {
      ...skin.pbrMetallicRoughness,
      baseColorFactor: [0.007, 0.008, 0.01, 1],
    };
  },
  suv({ parts }) {
    const part = (name) => parts.flat().find((one) => one.name === name);
    // The roof lining stood above the roof.
    const lining = part("Headliner").points;
    for (let i = 0; i < lining.length; i += 3) {
      lining[i] *= 0.88;
      lining[i + 1] -= 0.1;
      lining[i + 2] *= 0.88;
    }
    const paint = part("Paint_Pearl");
    // The red band of the tail lamps had no inside, so it showed through the windows as a magenta strip. The inside
    // of the bodywork now covers it, three millimetres further in.
    const tail = part("Tail");
    const start = paint.points.length / 3;
    paint.points.push(...tail.points.map((value, i) => value - tail.normals[i] * 0.003));
    paint.normals.push(...tail.normals);
    paint.indices.push(...tail.indices.map((corner) => corner + start));
    const dent = ball(2, 0.62, 0.7, 0.2);
    // The lower edge meets the black bumper, and stays.
    smooth(paint, (at) => dent(at) * clamp((at.y - 0.47) * 12), 400);
  },
  van({ parts }) {
    const part = (name) => parts.flat().find((one) => one.name === name);
    const paint = part("Paint_Pearl");
    const dark = part("Trim_2");
    // Under the front wings the body is torn, and it is in the dark on a real van.
    move(
      paint,
      dark,
      (at) => Math.hypot(at.z - 1.993, at.y - 0.394) < 0.56 && Math.abs(at.x) < 1.01,
    );
    const tear = ball(1.5, 0.82, 1.06, 0.18);
    smooth(paint, (at) => tear(at) * clamp((at.y - 0.735) * 25), 200);
    // The edge of the roof was dark and rough from some sides.
    // The back stays, because the bodywork above the rear doors is uneven under its smooth light.
    relight(paint, (at) => clamp((at.y - 2.1) * 5) * clamp((at.z + 2.65) * 4));
    // The front door handle was a torn lump. The door is smooth there now, with a plain handle on it.
    smooth(paint, ball(0.95, 1.31, 1.06, 0.17), 300);
    const handle = new CapsuleGeometry(0.026, 0.14, 4, 10).rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const start = dark.points.length / 3;
      const { position, normal } = handle.attributes;
      for (let i = 0; i < position.count; i += 1) {
        dark.points.push(
          position.getX(i) + 1.075 * side,
          position.getY(i) + 1.31,
          position.getZ(i) + 0.95,
        );
        dark.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      }
      dark.indices.push(...Array.from(handle.index.array, (i) => i + start));
    }
  },
};

// The checksums of the unrepaired files.
const SOURCES = {
  hatchback: "770255632ba67413b19a6fe61b08349e9244e3b7c4b2aaaf78826fbc0fb1d415",
  suv: "b7760dcce0d613a11690421fd2b7d5934e7026d1f02a8a41ccd6f92a472792a0",
  van: "2069d12e5606b94f65c7985e1777fbb8094a6f1c9eb89546a855975d0269c04b",
};

const only = process.argv.slice(2);
for (const [car, hash] of Object.entries(SOURCES)) {
  if (only.length > 0 && !only.includes(car)) continue;
  const path = join(FOLDER, `${car}.glb`);
  const before = readFileSync(path);
  if (createHash("sha256").update(before).digest("hex") !== hash)
    throw new Error(
      `${car}.glb is not the file that the prepare script writes. It may be repaired already.`,
    );
  const model = read(before);
  REPAIRS[car](model);
  const after = write(model);
  writeFileSync(path, after);
  console.log(`${car}: ${before.length} bytes before, ${after.length} after`);
}
