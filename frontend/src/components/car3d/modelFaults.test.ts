import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Mesh, MeshStandardMaterial, Raycaster, Vector3, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { MODEL_TO_CAR } from "./realParts";

// Small faults of the 3D files that a person could see from outside (#463, #471). scripts/repair-cars.mjs repairs them.

async function load(car: string): Promise<Object3D> {
  const file = readFileSync(join(process.cwd(), `src/assets/vehicles/3d/${car}.glb`));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(file).buffer, "");
  scene.applyMatrix4(MODEL_TO_CAR);
  scene.updateMatrixWorld(true);
  return scene;
}

/** The name of the first part that a line of sight meets, from one place towards another. Glass does not stop it. */
function seen(car: Object3D, from: readonly number[], to: readonly number[]): string | null {
  const eye = new Vector3(...from);
  const ray = new Raycaster(eye, new Vector3(...to).sub(eye).normalize());
  const hit = ray
    .intersectObject(car)
    .find(({ object }) => object instanceof Mesh && !object.material.transparent);
  return hit ? ((hit.object as Mesh).material as MeshStandardMaterial).name : null;
}

const steps = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / (count - 1));

describe("the hatchback", () => {
  it("is dark inside its wings, with no white slivers round the wheels", async () => {
    let skin: MeshStandardMaterial | undefined;
    (await load("hatchback")).traverse((part) => {
      if (part instanceof Mesh && part.material.name === "Skin") skin = part.material;
    });
    expect(Math.max(...skin!.color.toArray())).toBeLessThan(0.03);
  });
});

describe("the SUV", () => {
  let car: Object3D;
  beforeAll(async () => {
    car = await load("suv");
  });

  it("has its roof lining under the roof", () => {
    // The lining has no upper side, so only its height counts. A strip of it showed above the roof from low behind.
    let bare = 0;
    car.traverse((part) => {
      if (!(part instanceof Mesh) || part.material.name !== "Headliner") return;
      const { position } = part.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const at = new Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld);
        if (seen(car, at.toArray(), [at.x, 3, at.z]) === null) bare += 1;
      }
    });
    expect(bare).toBe(0);
  });

  it("shows no red lamp through the glass from the inside", () => {
    // From the seats to the whole back of the car.
    const back = steps(0.85, 1.55, 15).flatMap((y) =>
      steps(-0.85, 0.85, 18).map((z) => seen(car, [-0.6, 1.35, 0], [-2, y, z])),
    );
    expect(back).toContain("Paint_Pearl");
    expect(back.filter((name) => name?.startsWith("Tail"))).toEqual([]);
  });

  it("still has its red lamps on the outside", () => {
    for (const side of [-1, 1])
      expect(seen(car, [-4, 1.13, 0.6 * side], [-2, 1.13, 0.6 * side])).toMatch(/^Tail/);
  });
});

describe("the van", () => {
  let car: Object3D;
  beforeAll(async () => {
    car = await load("van");
  });

  it("has no torn paint under its front wings", () => {
    let torn = 0;
    const at = new Vector3();
    car.traverse((part) => {
      if (!(part instanceof Mesh) || part.material.name !== "Paint_Pearl") return;
      const { position } = part.geometry.attributes;
      const index = part.geometry.index!;
      for (let i = 0; i < index.count; i += 3) {
        const middle = new Vector3();
        for (const k of [0, 1, 2])
          middle.add(
            at.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(part.matrixWorld),
          );
        middle.divideScalar(3);
        if (Math.hypot(middle.x - 1.993, middle.y - 0.394) < 0.55 && Math.abs(middle.z) < 1)
          torn += 1;
      }
    });
    expect(torn).toBe(0);
  });

  it("takes the light on its roof as its own surface does, with no dark edge", () => {
    let wrong = 0;
    car.traverse((part) => {
      if (!(part instanceof Mesh) || part.material.name !== "Paint_Pearl") return;
      const { position, normal } = part.geometry.attributes;
      const index = part.geometry.index!;
      const place = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i));
      for (let i = 0; i < index.count; i += 3) {
        const a = place(i);
        const at = a.clone().applyMatrix4(part.matrixWorld);
        // The back is not part of it. The bodywork above the rear doors is uneven, and its smooth light hides that.
        if (at.y < 2.4 || at.x < -2.4) continue;
        const face = place(i + 1)
          .sub(a)
          .cross(place(i + 2).sub(a))
          .normalize();
        // Very thin triangles have no clear direction in the small numbers of the file.
        const isThin = place(i + 1).distanceTo(a) < 0.003 || place(i + 2).distanceTo(a) < 0.003;
        if (isThin) continue;
        for (const k of [0, 1, 2])
          if (new Vector3().fromBufferAttribute(normal, index.getX(i + k)).dot(face) < 0.6)
            wrong += 1;
      }
    });
    expect(wrong).toBe(0);
  });

  it("has a plain dark handle on both front doors", () => {
    for (const side of [-1, 1]) {
      const across = steps(0.89, 1.01, 7).map((x) => seen(car, [x, 1.31, 2 * side], [x, 1.31, 0]));
      expect(new Set(across)).toEqual(new Set(["Trim_2"]));
      // The door round it is smooth paint.
      for (const y of [1.24, 1.38])
        expect(seen(car, [0.95, y, 2 * side], [0.95, y, 0])).toBe("Paint_Pearl");
    }
  });
});
