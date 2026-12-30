import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  Triangle,
  Vector3,
  type BufferAttribute,
  type Object3D,
} from "three";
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

interface Face {
  corners: Vector3[];
  /** How each corner takes the light. */
  light: Vector3[];
  /** Which way the triangle itself faces. */
  way: Vector3;
  middle: Vector3;
}

/** The painted triangles, in metres on the car: x to the front, y up. Those with no clear direction are left out. */
function paint(car: Object3D): Face[] {
  const faces: Face[] = [];
  car.traverse((part) => {
    if (!(part instanceof Mesh) || part.material.name !== "Paint_Pearl") return;
    const { position, normal } = part.geometry.attributes as Record<string, BufferAttribute>;
    const index = part.geometry.index!;
    for (let i = 0; i < index.count; i += 3) {
      const place = (k: number) =>
        new Vector3()
          .fromBufferAttribute(position!, index.getX(i + k))
          .applyMatrix4(part.matrixWorld);
      const [a, b, c] = [place(0), place(1), place(2)];
      const light = [0, 1, 2].map((k) =>
        new Vector3()
          .fromBufferAttribute(normal!, index.getX(i + k))
          .transformDirection(part.matrixWorld),
      );
      const large = b.clone().sub(a).cross(c.clone().sub(a));
      // The model is a mirror image of the car, so its triangles run the other way round.
      if (part.matrixWorld.determinant() < 0) large.negate();
      if (large.length() < 2e-6) continue;
      const middle = a.clone().add(b).add(c).divideScalar(3);
      faces.push({ corners: [a, b, c], light, way: large.normalize(), middle });
    }
  });
  return faces;
}

const degrees = (a: Vector3, b: Vector3) => (a.angleTo(b) * 180) / Math.PI;

/** The largest angle at the edges that triangles share: between the triangles, or between their light. */
function largestAngle(faces: Face[], of: "way" | "light"): number {
  const edges = new Map<string, Vector3[][]>();
  const keyOf = (at: Vector3) =>
    at
      .toArray()
      .map((value) => Math.round(value * 2000))
      .join();
  for (const { corners, light, way } of faces) {
    const keys = corners.map(keyOf);
    keys.forEach((key, k) => {
      const next = (k + 1) % 3;
      // Both triangles name the two ends of an edge in the same order.
      const ends = key < keys[next]! ? [k, next] : [next, k];
      const edge = ends.map((end) => keys[end]).join("|");
      edges.set(edge, [
        ...(edges.get(edge) ?? []),
        of === "way" ? [way] : ends.map((end) => light[end]!),
      ]);
    });
  }
  const angles = [...edges.values()].flatMap(([first, ...others]) =>
    others.flatMap((other) => other.map((one, i) => degrees(one, first![i]!))),
  );
  expect(angles.length).toBeGreaterThan(0);
  return Math.max(...angles);
}

/** The painted triangles near a place, on both sides of the car. */
const near = (car: Object3D, x: number, y: number, out: number, size: number) =>
  paint(car).filter(
    ({ middle }) => Math.hypot(middle.x - x, middle.y - y, Math.abs(middle.z) - out) < size,
  );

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

  it("has no dent in its front bumper", () => {
    expect(largestAngle(near(car, 2, 0.62, 0.7, 0.1), "way")).toBeLessThan(10);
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

  it("has no torn edge behind its front wheels", () => {
    // Lower down, the paint ends at the black trim.
    const edge = near(car, 1.5, 0.82, 1.06, 0.1).filter(({ middle }) => middle.y > 0.8);
    expect(largestAngle(edge, "way")).toBeLessThan(10);
  });

  it("has no dark speck above its windscreen", () => {
    // Its triangles faced the wrong way, so their light came from behind.
    const wrong = paint(car).filter(
      ({ middle, light, way }) => middle.y > 2.1 && light.every((one) => one.dot(way) < 0),
    );
    expect(wrong).toHaveLength(0);
  });

  it("shows no hard line in the light on its roof and the sides above its doors", () => {
    const top = paint(car).filter(({ middle }) => middle.y > 2.1 && middle.x > -2.4);
    expect(largestAngle(top, "light")).toBeLessThan(10);
  });

  it("shows no dark line at the far edge of its roof", () => {
    // Where the light of the paint points away from the eye, the edge is black. We measure how wide that is, from both
    // sides of the van, a little above it.
    const body: Mesh[] = [];
    car.traverse((part) => {
      if (part instanceof Mesh && part.material.name === "Paint_Pearl") body.push(part);
    });
    const STEP = 0.0005;
    const widths = [-1, 1].flatMap((side) => {
      const angle = (8 * Math.PI) / 180;
      const sight = new Vector3(0, -Math.sin(angle), -side * Math.cos(angle));
      const up = new Vector3(0, Math.cos(angle), -side * Math.sin(angle));
      return steps(-2, 1, 7).map((x) => {
        const eye = new Vector3(x, 2.3, 0).addScaledVector(sight, -5);
        const hit = (height: number) =>
          new Raycaster(eye.clone().addScaledVector(up, height), sight).intersectObjects(body)[0];
        let [low, high] = [0, 0.7];
        while (high - low > STEP / 5) {
          const half = (low + high) / 2;
          if (hit(half)) low = half;
          else high = half;
        }
        let dark = 0;
        for (let down = STEP / 2; down < 0.008; down += STEP) {
          const { object, face, barycoord } = hit(low - down)!;
          const light = Triangle.getInterpolatedAttribute(
            (object as Mesh).geometry.attributes.normal as BufferAttribute,
            face!.a,
            face!.b,
            face!.c,
            barycoord!,
            new Vector3(),
          );
          if (light.transformDirection(object.matrixWorld).dot(sight) > 0) dark += STEP;
        }
        return dark;
      });
    });
    expect(widths.reduce((sum, width) => sum + width, 0) / widths.length).toBeLessThan(0.0012);
  });

  it("has a plain dark handle on both front doors", () => {
    for (const side of [-1, 1]) {
      const across = steps(0.89, 1.01, 7).map((x) => seen(car, [x, 1.31, 2 * side], [x, 1.31, 0]));
      expect(new Set(across)).toEqual(new Set(["Trim_2"]));
      // The door round it is smooth paint, and takes the light as one surface.
      for (const y of [1.24, 1.38])
        expect(seen(car, [0.95, y, 2 * side], [0.95, y, 0])).toBe("Paint_Pearl");
    }
    const inwards = near(car, 0.95, 1.31, 1.03, 0.1).filter(({ corners, light }) =>
      light.some((one, i) => one.z * Math.sign(corners[i]!.z) < 0.9),
    );
    expect(inwards).toHaveLength(0);
  });
});
