// Shared binary glTF writer. Keep the quantisation scale in sync with the mesh nodes.
export function carFile(asset, scenes, scene, nodes) {
  const extensionsRequired = ["KHR_mesh_quantization"];
  const doc = {
    asset,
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
    if (vertices.length > 65536) throw new Error("Split this material before packing");
    const remap = new Map(vertices.map((v, i) => [v, i]));
    const count = vertices.length;
    const xyz = new Int16Array(count * 4),
      directions = new Int8Array(count * 4);
    const min = [32767, 32767, 32767],
      max = [-32767, -32767, -32767];
    vertices.forEach((v, i) => {
      for (let axis = 0; axis < 3; axis++) {
        const value = Math.round((positions[3 * v + axis] * 32767) / 3);
        if (!Number.isFinite(value) || Math.abs(value) > 32767)
          throw new Error("Position outside the three metre range");
        min[axis] = Math.min(min[axis], value);
        max[axis] = Math.max(max[axis], value);
        xyz[4 * i + axis] = value;
        directions[4 * i + axis] = Math.round(normals[3 * v + axis] * 127);
      }
    });
    const vector = { type: "VEC3", normalized: true, count };
    return {
      indices: store(
        Uint16Array.from(indices, (v) => remap.get(v)),
        { componentType: 5123, type: "SCALAR", count: indices.length },
      ),
      attributes: {
        POSITION: store(xyz, { ...vector, componentType: 5122, min, max }, 8),
        NORMAL: store(directions, { ...vector, componentType: 5120 }, 4),
      },
    };
  }
  return {
    doc,
    pack,
    finish() {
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
      return Buffer.concat([
        Buffer.from(header.buffer),
        padded,
        Buffer.from(binary.buffer),
        ...chunks,
      ]);
    },
  };
}
