import * as T from "three";
import { panels } from "./van-panels.mjs";

// Follow connected faces, joining duplicates along the texture seams. Three
// tyres are separate islands. The fourth touches the right rear arch.
function removeWheels(g) {
  const { position: p } = g.attributes,
    ids = g.index.array;
  const vertices = new Map(),
    points = [];
  for (let i = 0; i < p.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(p, i);
    const key = v.toArray().join(",");
    if (!vertices.has(key)) vertices.set(key, { v, near: new Set() });
    points.push(vertices.get(key));
  }
  for (let i = 0; i < ids.length; i += 3) {
    const tri = [points[ids[i]], points[ids[i + 1]], points[ids[i + 2]]];
    for (const a of tri) for (const b of tri) a.near.add(b);
  }
  function visit(seed, accept) {
    const found = new Set([seed]);
    for (const point of found) for (const next of point.near) if (accept(next.v)) found.add(next);
    return found;
  }
  const roof = points.reduce((a, b) => (a.v.y > b.v.y ? a : b));
  const shell = visit(roof, () => true);
  const bottom = [...shell].reduce((a, b) => (a.v.y < b.v.y ? a : b));
  const wheel = visit(
    bottom,
    ({ x, y, z }) => x > 0.241 && x < 0.336 && Math.hypot(y + 0.326, z + 0.59) < 0.128,
  );
  const indices = [];
  for (let i = 0; i < ids.length; i += 3) {
    const tri = ids.subarray(i, i + 3);
    if (tri.every((j) => shell.has(points[j]) && !wheel.has(points[j]))) indices.push(...tri);
  }
  g.setIndex(indices);
}

function cab(donor) {
  const parts = [];
  for (const name of ["interior", "steering_wheel"])
    donor.getObjectByName(name).traverse((o) => {
      if (!o.isMesh || o.material.name === "screen") return;
      const g = o.geometry,
        pos = [];
      for (let i = 0; i < g.attributes.position.count; i++) {
        const v = new T.Vector3()
          .fromBufferAttribute(g.attributes.position, i)
          .applyMatrix4(o.matrixWorld);
        pos.push(...v.toArray());
      }
      parts.push({
        name: name === "steering_wheel" ? "wheel" : o.material.name,
        ix: Array.from(g.index.array),
        pos,
      });
    });
  return parts;
}

function fitWheels(fit, donor) {
  const names = { brake_disc: "Disc", caliper: "Caliper_Black", tire: "Tyre" };
  for (const key of ["FL", "FR", "RL", "RR"]) {
    const wheel = donor.getObjectByName("wheel_" + key);
    const mount = new T.Group();
    mount.position.set(
      key.endsWith("L") ? 0.287 : -0.287,
      -0.326,
      key.startsWith("F") ? 0.643 : -0.584,
    );
    mount.scale.setScalar(0.127 / 0.352);
    const centre = new T.Matrix4().makeTranslation(
      -wheel.position.x,
      -wheel.position.y,
      -wheel.position.z,
    );
    for (const part of [wheel, donor.getObjectByName("caliper_" + key)])
      part.traverse((o) => {
        if (!o.isMesh) return;
        const mesh = o.clone();
        mesh.matrixAutoUpdate = false;
        mesh.matrix.multiplyMatrices(centre, o.matrixWorld);
        mesh.material = o.material.clone();
        mesh.material.name = names[o.material.name] ?? o.material.name;
        mount.add(mesh);
      });
    fit.add(mount);
  }
}

// Replace the baked texture with plain paint, lower trim and mirror glass.
function splitShell(fit, shell, paint) {
  const g = shell.geometry,
    p = g.attributes.position,
    ids = g.index.array;
  const trim = new T.MeshStandardMaterial({ name: "Moulding", color: 0x292f34 });
  const mirror = new T.MeshStandardMaterial({
    name: "Mirror",
    color: 0x8da4b1,
    metalness: 0.68,
    roughness: 0.15,
  });
  const groups = new Map([
    [paint, []],
    [trim, []],
    [mirror, []],
  ]);
  for (let i = 0; i < ids.length; i += 3) {
    const tri = ids.subarray(i, i + 3);
    const v = new T.Vector3();
    for (const j of tri) v.add(new T.Vector3().fromBufferAttribute(p, j));
    const { x, y, z } = v.divideScalar(3);
    const atMirror = Math.abs(x) > 0.34 && y > -0.08 && z > 0.4;
    const dark = y < -0.235 || atMirror;
    const glass = atMirror && tri.some((j) => g.attributes.normal.getZ(j) < -0.72);
    groups.get(glass ? mirror : dark ? trim : paint).push(...tri);
  }
  for (const [material, indices] of groups) {
    const part = g.clone();
    part.setIndex(indices);
    fit.add(new T.Mesh(part, material));
  }
}

export function van(mint, donor) {
  const fit = new T.Group();
  donor.updateMatrixWorld(true);
  const shell = mint.getObjectByName("Mesh");
  removeWheels(shell.geometry);
  const paint = panels(fit, shell, cab(donor));
  splitShell(fit, shell, paint);
  fitWheels(fit, donor);
  // Put the tyres on the ground. The viewer mirrors x for UK traffic,
  // so put the steering wheel at positive x and the sliding door opposite.
  fit.scale.set(-3.1, 3.1, 3.1);
  fit.position.y = 0.453 * 3.1;
  return fit;
}
