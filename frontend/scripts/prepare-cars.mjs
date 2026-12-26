import { crossover } from "./crossover.mjs";
import { fitNodes, runningGear, finish } from "./crossover-parts.mjs";
// Run from frontend with the directory of the four original files. See LICENCE.md.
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
  const Type =
    a.componentType === 5126 ? Float32Array : a.componentType === 5125 ? Uint32Array : Uint16Array;
  const dimensions = a.type === "VEC3" ? 3 : 1;
  const stride = view.byteStride / Type.BYTES_PER_ELEMENT || dimensions;
  const input = new Type(
    bin.buffer,
    bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
    view.byteLength / Type.BYTES_PER_ELEMENT - (a.byteOffset ?? 0) / Type.BYTES_PER_ELEMENT,
  );
  return Type.from(
    { length: a.count * dimensions },
    (_, i) => input[Math.floor(i / dimensions) * stride + (i % dimensions)],
  );
}

function parse(source) {
  const end = 20 + source.readUInt32LE(12);
  const doc = JSON.parse(source.toString("utf8", 20, end));
  return [doc, (index) => unpack(doc, source.subarray(end + 8), index)];
}

function prepare(source, compact) {
  const [original, read] = parse(source);
  const { asset, scenes, scene, nodes } = original;
  if (compact) {
    fitNodes(nodes);
    const body = {
      title: "Compact SUV",
      author: "Mint",
      source: "https://mint.gg/free-3d-models/compact-suv",
      license: "CC0",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    };
    asset.extras = {
      title: "Compact SUV with Luxury SUV parts",
      sources: [body, asset.extras],
      credit: `"Compact SUV" by Mint (${body.source}), CC0. ${asset.extras.credit}. Modified by Kerbscope.`,
      changes:
        "Smoothed body, new glass, lamps and trim, fitted cabin and running gear, reduced detail and blank plates.",
    };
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
      const meshId = original.meshes.indexOf(mesh);
      if (compact && !runningGear(meshId, material.name, position, normal)) continue;
      for (const [name, indices] of split(material.name, read(p.indices), position)) {
        const ratio = compact
          ? meshId === 1
            ? 0.55
            : 0.4
          : name === "Windscreen"
            ? 1
            : /^(Gap|Paint_|Glass|Lens|Mirror)/.test(name)
              ? 0.5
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
        if (compact && name.startsWith("Seat")) pbr.baseColorFactor = [0.145, 0.144, 0.14, 1];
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
      for (const { name, indices, position, normal } of compact) {
        const material = doc.materials.push(finish(name)) - 1;
        primitives.push({ ...pack(indices, position, normal), material });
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
function checked(name, hash) {
  const source = readFileSync(join(process.argv[2], name + ".glb"));
  if (createHash("sha256").update(source).digest("hex") !== hash)
    throw new Error("Check the licence and layout of the changed file: " + name);
  return source;
}
for (const [shape, name, hash] of sources) {
  const compact =
    shape === "suv"
      ? crossover(
          ...parse(
            checked(
              "compact-suv",
              "579ca1c187ef3106260539f3489b830ac6ef269950f142743cf3433407a0cadf",
            ),
          ),
        )
      : null;
  const result = prepare(checked(name, hash), compact);
  console.log(shape, result.length);

  if (result.length > 1024 * 1024) throw new Error(shape + " exceeds the repository file limit");

  writeFileSync("src/assets/vehicles/3d/" + shape + ".glb", result);
}
