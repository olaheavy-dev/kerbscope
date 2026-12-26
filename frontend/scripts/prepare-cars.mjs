import { Vector3 } from "three";
import { trim, details } from "./crossover.mjs";
// Run from frontend with the directory of the three original files. See LICENCE.md.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

const sources = [
  ["saloon", "sport-sedan", "f17f4ab1b646743e5593266262b447744ea82aaf096d8a24863b1010bab6d7bf"],
  ["suv", "luxury-suv", "40990c9f7c06e5407d8f52186ec2a393322e339acfaf88cd8a50e382daa5f8b8"],
  ["coupe", "grand-tourer", "7998bce260ca45c5f0a5a9eea5ceb06c76c0f61399e1e2394c4dcaca0383c9c4"],
];

// Match the hatchback palette. Without textures the windows still show the seats and steering wheel.
function colour(name) {
  if (name === "Plate_Front") return [0.9, 0.91, 0.88, 1];
  if (name === "Plate_Rear") return [0.89, 0.54, 0.03, 1];
  if (name === "Mesh_Chrome") return [0.32, 0.34, 0.37, 1];
  const grey = /Tyre|Tread|Mesh_Hex/.test(name)
    ? 0.012
    : name === "Sidewall"
      ? 0.014
      : name.includes("Insert")
        ? 0.055
        : name.startsWith("Seat")
          ? 0.03
          : 0.02;
  return [grey, grey, grey * 1.1, 1];
}

// Find the whole connected pane containing the foremost glass vertex. Side windows overlap
// the windscreen along the car's length, so a cut at a fixed distance would include them.
function windscreen(indices, position) {
  const pane = new Set([
    indices.reduce((a, b) => (position[a * 3 + 2] > position[b * 3 + 2] ? a : b)),
  ]);
  let previous;
  do {
    previous = pane.size;
    for (let i = 0; i < indices.length; i += 3) {
      const triangle = indices.subarray(i, i + 3);
      if (triangle.some((v) => pane.has(v))) for (const v of triangle) pane.add(v);
    }
  } while (previous !== pane.size);
  return pane;
}

function split(name, indices, position) {
  if (name === "Glass") {
    const pane = windscreen(indices, position);
    return [
      ["Windscreen", indices.filter((v) => pane.has(v))],
      ["Glass", indices.filter((v) => !pane.has(v))],
    ];
  }
  if (name === "Plate")
    return [
      ["Plate_Front", indices.filter((v) => position[3 * v + 2] > 0)],
      ["Plate_Rear", indices.filter((v) => position[3 * v + 2] < 0)],
    ];
  return [[name, indices]];
}

// Only the pinned files below are supported. Their attributes can share a buffer with a stride.
function unpack(doc, bin, index) {
  const a = doc.accessors[index],
    view = doc.bufferViews[a.bufferView];
  const Type = a.componentType === 5126 ? Float32Array : Uint16Array;
  const dimensions = a.type === "VEC3" ? 3 : 1;
  const stride = view.byteStride / Type.BYTES_PER_ELEMENT || dimensions;
  const input = new Type(
    bin.buffer,
    bin.byteOffset + view.byteOffset + (a.byteOffset ?? 0),
    view.byteLength / Type.BYTES_PER_ELEMENT - (a.byteOffset ?? 0) / Type.BYTES_PER_ELEMENT,
  );
  return Type.from(
    { length: a.count * dimensions },
    (_, i) => input[Math.floor(i / dimensions) * stride + (i % dimensions)],
  );
}

// A compact crossover. The source axes are width, height and distance towards the nose.
// Scale the running gear uniformly, including the centres of the separate wheels.
const wheelScale = 2.665 / 2.97;
function profile(y, z) {
  const ramp = (v) => Math.min(1, Math.max(0, v));
  const rear = ramp((-z - 0.35) / 1.85);
  const cabin = ramp((y - 1.08) / 0.72);
  const bonnet = ramp((z - 0.9) / 1.55);
  // Bring the top of the tailgate forward and lower the roof over the boot.
  // Keep the lower edge of the side glass rising towards the back.
  // Round the roof over the seats and lean the hatch forward. The top moves
  // more than the base so the bumper, wheelbase and floor stay in place.
  const slope = ramp((0.25 - z) / 2.35);
  const upper = ramp((y - 1.03) / 0.8);
  const height =
    y * wheelScale -
    0.104 * slope ** 2 * upper -
    cabin * (0.03 + 0.11 * rear * rear) +
    0.065 * rear * rear * ramp((y - 0.86) / 0.28) * (1 - cabin) -
    0.065 * bonnet * ramp((y - 0.48) / 0.6);
  const length =
    z * wheelScale +
    0.26 * cabin * rear * rear +
    0.24 * upper * slope ** 2 +
    0.077 * rear ** 3 * ramp((y - 0.5) / 0.68) +
    0.2 * ramp((y - 0.79) / 0.35) * ramp((z + 0.15) / 0.95) * ramp((1.8 - z) / 0.83) -
    0.08 * cabin * ramp(z + 0.45) +
    0.03 * ramp((-z - 1.96) / 0.54);
  return [height, length];
}

// Reshape the body and trim together, so seams and door handles stay on the panels.
function panelPoint(x, y, z, plate) {
  const [height, length] = profile(y, z);
  const ramp = (v) => Math.max(0, Math.min(1, v));
  const blend = (v) => ramp(v) ** 2 * (3 - 2 * ramp(v));
  const bell = (v) => Math.exp(-v * v);
  const side = blend((Math.abs(x) - 0.76) / 0.17);
  const rear = blend((-z - 0.36) / 0.94) * blend((2.4 + z) / 0.52);
  // Raise the sill of the back window and pinch its far corner beneath the roof.
  const glass = blend((Math.abs(x) - 0.49) / 0.32) * rear;
  const lift =
    glass *
    (0.18 * blend((y - 0.87) / 0.28) * (1 - blend((y - 1.14) / 0.52)) -
      0.026 * blend((y - 1.39) / 0.28));
  const door = blend((1.23 - Math.abs(z)) / 0.53);
  const crease = 0.71 - 0.125 * z + 0.167 * z * z;
  const waist =
    door * (0.015 * bell((y - crease) / 0.12) - 0.026 * bell((y - crease + 0.15) / 0.15));
  const shoulder = 0.036 * bell((z + 1.44) / 0.55) * bell((y - 1.03) / 0.2);
  const inset = 0.014 * door * bell((y - 0.83) / 0.28);
  // Taper the corners in plan view and soften the lower edge of the boot.
  const tail = blend((-z - 1.65) / 0.9);
  const corner = blend((Math.abs(x) - 0.3) / 0.7);
  const taper = 0.085 * tail * corner + 0.047 * glass * blend((y - 1.1) / 0.58);
  return new Vector3(
    x * (plate ? 1 : wheelScale) + Math.sign(x) * (side * (waist + shoulder - inset) - taper),
    height + lift - 0.023 * glass * blend((y - 0.9) / 0.36),
    length +
      glass * 0.06 * blend((y - 0.98) / 0.38) +
      tail * (0.11 * corner + 0.06 * blend((0.6 - y) / 0.4)),
  );
}

function crossover(position, normal, body, plate) {
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i],
      y = position[i + 1],
      z = position[i + 2];
    if (!body) {
      for (let axis = 0; axis < 3; axis++) position[i + axis] *= wheelScale;
      continue;
    }
    const p = panelPoint(x, y, z, plate);
    p.toArray(position, i);
    // Transform the normals using the local slopes along all three axes.
    const step = 0.0001;
    const dx = panelPoint(x + step, y, z, plate).sub(p);
    const dy = panelPoint(x, y + step, z, plate).sub(p);
    const dz = panelPoint(x, y, z + step, plate).sub(p);
    const n = new Vector3().crossVectors(dy, dz).multiplyScalar(normal[i]);
    n.addScaledVector(new Vector3().crossVectors(dz, dx), normal[i + 1]);
    n.addScaledVector(new Vector3().crossVectors(dx, dy), normal[i + 2]);
    n.normalize().toArray(normal, i);
  }
}

function prepare(source, compact) {
  const end = 20 + source.readUInt32LE(12);
  const original = JSON.parse(source.toString("utf8", 20, end));
  const read = (index) => unpack(original, source.subarray(end + 8), index);
  const { asset, scenes, scene, nodes } = original;
  if (compact)
    for (const node of nodes) {
      if (node.name === "Steering_Wheel") {
        node.translation[2] = profile(node.translation[1], node.translation[2])[1] / wheelScale;
      }
      if (node.translation) node.translation = node.translation.map((v) => v * wheelScale);
    }
  const extensionsRequired = ["KHR_mesh_quantization"];
  const doc = {
    asset: { ...asset, generator: "Kerbscope prepare-cars.mjs" },
    scene,
    scenes,
    nodes,
    extensionsUsed: extensionsRequired,
    extensionsRequired,
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
  };
  const chunks = [];
  let offset = 0;
  function store(data, info, stride) {
    const bufferView =
      doc.bufferViews.push({
        buffer: 0,
        byteOffset: offset,
        byteLength: data.byteLength,
        byteStride: stride,
        target: stride ? 34962 : 34963,
      }) - 1;
    const pad = Buffer.alloc((4 - (data.byteLength % 4)) % 4);
    chunks.push(Buffer.from(data.buffer), pad);
    offset += data.byteLength + pad.length;
    return doc.accessors.push({ bufferView, ...info }) - 1;
  }
  // Store a position as three signed shorts and a normal as three signed bytes. glTF requires
  // four-byte alignment. Each mesh has its own scale so child translations stay in metres.
  function pack(indices, positions, normals) {
    const vertices = [...new Set(indices)];
    const remap = new Map(vertices.map((v, i) => [v, i]));
    const count = vertices.length;
    const xyz = new Int16Array(count * 4),
      directions = new Int8Array(count * 4);
    const min = [32767, 32767, 32767],
      max = [-32767, -32767, -32767];
    vertices.forEach((v, i) => {
      for (let axis = 0; axis < 3; axis++) {
        const value = Math.round((positions[3 * v + axis] * 32767) / 3);
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
        xyz[4 * i + axis] = value;
        directions[4 * i + axis] = Math.round(normals[3 * v + axis] * 127);
      }
    });
    const vector = { type: "VEC3", normalized: true, count };
    return {
      indices: store(
        indices.map((v) => remap.get(v)),
        { componentType: 5123, type: "SCALAR", count: indices.length },
      ),
      attributes: {
        POSITION: store(xyz, { ...vector, componentType: 5122, min, max }, 8),
        NORMAL: store(directions, { ...vector, componentType: 5120 }, 4),
      },
    };
  }
  for (const mesh of original.meshes) {
    const primitives = [];
    for (const p of mesh.primitives) {
      const material = original.materials[p.material];
      if (
        /^(Screens|Screen_Edge|Belt|Belt_Red|Speaker|Pedal|Under|Carpet|Bolt)$/.test(material.name)
      )
        continue;
      const position = read(p.attributes.POSITION),
        normal = read(p.attributes.NORMAL);
      const groups = compact
        ? trim(material.name, read(p.indices), position)
        : [[material.name, read(p.indices)]];
      if (compact)
        crossover(position, normal, mesh === original.meshes[0], material.name.startsWith("Plate"));
      for (const [name, indices] of groups.flatMap(([label, idx]) => split(label, idx, position))) {
        const ratio =
          name === "Windscreen"
            ? 1
            : /^(Gap|Paint_|Glass|Lens|Mirror)/.test(name)
              ? compact
                ? 0.47
                : 0.5
              : 0.3;
        const [simplified] = MeshoptSimplifier.simplify(
          indices,
          position,
          3,
          Math.max(3, Math.floor((indices.length * ratio) / 3) * 3),
          0.008,
        );
        const { baseColorTexture, ...pbr } = material.pbrMetallicRoughness;
        if (baseColorTexture) pbr.baseColorFactor = colour(name);
        if (name === "Contrast" || (compact && ["Chrome", "Mesh_Chrome"].includes(name)))
          Object.assign(pbr, {
            baseColorFactor: [0.012, 0.016, 0.022, 1],
            metallicFactor: 0.22,
            roughnessFactor: 0.28,
          });
        if (compact && ["Lens_Red", "Lamp_RedDark"].includes(name))
          pbr.baseColorFactor = [0.055, 0.004, 0.006, 1];
        if (compact && name === "LED_Red") material.emissiveFactor = [0.25, 0.004, 0.002];
        // Use the hatchback's silver wheel finish so the spokes are visible against the tyre.
        if (mesh !== original.meshes[0] && /^(Alloy|Alloy_Black|Alloy_Gun)$/.test(name)) {
          pbr.baseColorFactor = [0.6, 0.62, 0.65, 1];
          pbr.roughnessFactor = 0.35;
          pbr.metallicFactor = 0.5;
        }
        if (name.startsWith("Plate_")) pbr.roughnessFactor = 0.6;
        const index =
          doc.materials.push({
            name,
            pbrMetallicRoughness: pbr,
            alphaMode: material.alphaMode,
            doubleSided: material.doubleSided,
            emissiveFactor: material.emissiveFactor,
          }) - 1;
        primitives.push({ ...pack(simplified, position, normal), material: index });
      }
    }
    if (compact && mesh === original.meshes[0]) {
      const palette = {
        Piano: [0.006, 0.009, 0.012],
        Pattern: [0.13, 0.145, 0.16],
        TrimLine: [0.32, 0.36, 0.4],
        RunningLight: [0.88, 0.95, 1],
        Tail: [0.12, 0.002, 0.003],
        TailLight: [1, 0.012, 0.004],
        Cladding: [0.018, 0.022, 0.026],
        Intake: [0.008, 0.011, 0.015],
        Fog: [0.24, 0.27, 0.3],
      };
      for (const [name, { positions, indices }] of details()) {
        const normal = new Float32Array(positions.length);
        for (let i = 0; i < positions.length; i += 3) {
          if (name === "Cladding") normal[i] = Math.sign(positions[i]);
          else normal[i + 2] = name.startsWith("Tail") ? -1 : 1;
        }
        // Mirroring reverses triangle order. Face each strip towards its
        // surface normal so both halves catch the same light.
        const point = (i) => new Vector3().fromArray(positions, indices[i] * 3);
        for (let i = 0; i < indices.length; i += 3) {
          const a = point(i);
          const face = point(i + 1)
            .sub(a)
            .cross(point(i + 2).sub(a));
          if (face.dot(new Vector3().fromArray(normal, indices[i] * 3)) < 0)
            [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
        }
        crossover(positions, normal, true, false);
        const rgb = palette[name];
        const material =
          doc.materials.push({
            name,
            doubleSided: true,
            pbrMetallicRoughness: {
              baseColorFactor: [...rgb, 1],
              metallicFactor: 0.15,
              roughnessFactor: 0.52,
            },
            emissiveFactor: name.endsWith("Light") ? rgb : [0, 0, 0],
          }) - 1;
        primitives.push({ ...pack(new Uint16Array(indices), positions, normal), material });
      }
    }
    doc.meshes.push({ primitives });
  }
  for (const node of [...nodes]) {
    if (node.children) {
      node.children.push(nodes.push({ mesh: node.mesh, scale: [3, 3, 3] }) - 1);
      delete node.mesh;
    } else node.scale = [3, 3, 3];
  }
  doc.buffers = [{ byteLength: offset }];
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const header = new Uint32Array([
    0x46546c67,
    2,
    28 + padded.length + offset,
    padded.length,
    0x4e4f534a,
  ]);
  const binary = new Uint32Array([offset, 0x004e4942]);
  return Buffer.concat([Buffer.from(header.buffer), padded, Buffer.from(binary.buffer), ...chunks]);
}

await MeshoptSimplifier.ready;
for (const [shape, name, hash] of sources) {
  const source = readFileSync(join(process.argv[2], name + ".glb"));
  if (createHash("sha256").update(source).digest("hex") !== hash)
    throw new Error("Check the licence and layout of the changed file: " + name);
  const result = prepare(source, shape === "suv");
  if (result.length > 1024 * 1024) throw new Error(shape + " exceeds the repository file limit");
  console.log(shape, result.length);
  writeFileSync("src/assets/vehicles/3d/" + shape + ".glb", result);
}
