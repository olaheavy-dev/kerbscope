// Run from frontend. See src/assets/vehicles/3d/LICENCE.md for the original files.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { carFile } from "./car-file.mjs";
import { estate } from "./estate.mjs";
import { van } from "./van.mjs";

const output = "src/assets/vehicles/3d";
async function load(path, hash) {
  const file = readFileSync(path);
  if (createHash("sha256").update(file).digest("hex") !== hash)
    throw new Error("Check the source and licence of " + path);
  // Keep the original binary chunk, but omit all texture references before loading in Node.
  const end = 20 + file.readUInt32LE(12);
  const data = JSON.parse(file.toString("utf8", 20, end), (key, v) =>
    key.endsWith("Texture") ? undefined : v,
  );
  delete data.images;
  delete data.textures;
  delete data.samplers;
  for (const key of ["extensionsRequired", "extensionsUsed"])
    if (data[key]) data[key] = data[key].filter((k) => k !== "KHR_texture_basisu");
  const header = Buffer.from(file.subarray(0, 20));
  const json = Buffer.from(JSON.stringify(data));
  const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const glb = Buffer.concat([header, padded, file.subarray(end)]);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(padded.length, 12);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.parseAsync(new Uint8Array(glb).buffer, "");
}

// Bake transforms into the coordinates. Group panels with the same finish
// so a door made from several surfaces only takes one draw call.
function save(file, root, extras) {
  const scene = { nodes: [] },
    nodes = [];
  const { doc, pack, finish } = carFile({ version: "2.0", extras }, [scene], 0, nodes);
  function node(name, mesh, translation, rotation) {
    scene.nodes.push(nodes.push({ name, mesh, scale: [3, 3, 3], translation, rotation }) - 1);
  }
  function mesh(group, transform = new T.Matrix4()) {
    const batches = new Map();
    group.traverseVisible((o) => {
      if (!o.isMesh) return;
      const mat = o.material;
      const key = mat.name || mat;
      if (!batches.has(key)) batches.set(key, { mat, positions: [], normals: [], indices: [] });
      const { positions, normals, indices } = batches.get(key);
      const offset = positions.length / 3;
      const matrix = transform.clone().multiply(o.matrixWorld);
      const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
      const { position, normal } = o.geometry.attributes;
      const v = new T.Vector3();
      for (let i = 0; i < position.count; i++) {
        positions.push(...v.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray());
        normals.push(...v.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix).toArray());
      }
      const ids = o.geometry.index.array;
      const flip = matrix.determinant() < 0;
      for (let i = 0; i < ids.length; i += 3)
        indices.push(
          offset + ids[i],
          offset + ids[i + (flip ? 2 : 1)],
          offset + ids[i + (flip ? 1 : 2)],
        );
    });
    const primitives = [];
    for (const { mat, positions, normals, indices } of batches.values()) {
      if (!indices.length) throw new Error("Empty part " + mat.name);
      const material =
        doc.materials.push({
          name: mat.name || "Trim_" + doc.materials.length,
          pbrMetallicRoughness: {
            baseColorFactor: [...mat.color.toArray(), mat.opacity],
            metallicFactor: mat.metalness,
            roughnessFactor: mat.roughness,
          },
          alphaMode: mat.transparent ? "BLEND" : undefined,
          doubleSided: mat.side === T.DoubleSide,
          emissiveFactor: mat.emissive.toArray(),
        }) - 1;
      primitives.push({ ...pack(indices, positions, normals), material });
    }
    return doc.meshes.push({ primitives }) - 1;
  }
  root.updateMatrixWorld(true);
  const steering = root.getObjectByName("Steering_Wheel");
  node(steering.name, mesh(steering));
  steering.visible = false;
  // The saloon shares a single set of wheel vertices at all four corners.
  const first = root.getObjectByName("Wheel_FL");
  if (first) {
    const wheel = mesh(
      first,
      new T.Matrix4().makeTranslation(-first.position.x, -first.position.y, -first.position.z),
    );
    for (const id of ["FL", "FR", "RL", "RR"]) {
      const o = root.getObjectByName("Wheel_" + id);
      node(o.name, wheel, o.position.toArray(), o.quaternion.toArray());
      o.visible = false;
    }
  }
  node("Body", mesh(root));
  const bytes = finish();
  const triangles = nodes.reduce(
    (sum, n) =>
      sum +
      doc.meshes[n.mesh].primitives.reduce(
        (total, p) => total + doc.accessors[p.indices].count / 3,
        0,
      ),
    0,
  );
  console.log(file, bytes.length, "bytes,", triangles, "triangles");
  writeFileSync(join(output, file + ".glb"), bytes);
}

const saloon = await load(
  join(output, "saloon.glb"),
  "c524c1b2959ab631867ec7e24c827e8373d339ac209f0a84e43bc611aeadaa71",
);
estate(saloon.scene);
save("estate", saloon.scene, {
  ...saloon.asset.extras,
  changes:
    "Kerbscope estate conversion. New rear roof, rails, side glass, tailgate, wiper and spoiler on the adapted saloon.",
});
const mint = await load(
  join(process.argv[2], "white-delivery-van.glb"),
  "c3ee05226957ba82ae948b67933f40a586e00145b873397116b0ccf344b3828e",
);
const tevy = await load(
  join(process.argv[2], "delivery-van.glb"),
  "1d76ab54664f2762964e80972229297078a1a3756e3d202e6b7cc020af08afab",
);
save("van", van(mint.scene, tevy.scene), {
  sources: [
    {
      author: "Mint",
      title: "White Delivery Van",
      source: "https://mint.gg/free-3d-models/white-delivery-van",
      license: "CC0",
    },
    {
      author: "Tevy",
      title: "High-Roof Delivery Van",
      source: "https://tevy.dev/models/delivery-van",
      license: "CC0",
    },
  ],
  licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  changes:
    "Kerbscope panels, lights, glass, grille, trim, blank plates and fitted wheels, brakes and cab.",
});
