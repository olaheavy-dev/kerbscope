import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Box3,
  Vector3,
  Triangle,
  Group,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { shortName } from "@/lib/vehicles/shortNames";
import { anchorFor } from "./anchors";
import { placeNotes, placeOf } from "./place";
import { MODEL_TO_CAR, partGeometry, highlightAnchors, pinAnchor, realPartFor } from "./realParts";
import { MODELS, measuresOf, cameraDistance, roofHeight } from "./shapes";

type Example = {
  text: string;
  type: string;
  zone: string;
  side: string | null;
  end: string | null;
  highlight: string | null;
};

// The .NET response reader checks each zone against this same file.
const examples: Example[] = JSON.parse(
  readFileSync(
    join(process.cwd(), "../backend/tests/Kerbscope.UnitTests/Data/mot-parts.json"),
    "utf8",
  ),
);

// Only complete standard lines, including three without short names. No appended comments.
const extraLines = new Set([
  "Engine MIL inoperative or indicates a malfunction",
  "Nearside Front Nail in tyre",
  "Nearside Headlamp aim too low",
]);

it("keeps the shared MOT examples anonymous and distinct", () => {
  const lines = examples.map((row) => row.text);
  // Removing a case must be a deliberate change to this reviewed set.
  expect(lines).toHaveLength(41);
  expect(lines).toEqual([...new Set(lines)].sort());
  for (const row of examples) {
    expect(Object.keys(row).sort()).toEqual(["end", "highlight", "side", "text", "type", "zone"]);
    expect(["ADVISORY", "DANGEROUS", "MAJOR", "MINOR", "PRS"]).toContain(row.type);
    expect(extraLines.has(row.text) || shortName(row.text.replace(/ both$/, "")) !== null).toBe(
      true,
    );
  }
});

describe.each([
  ["Hatchback", -0.08, 0.86, 0.69],
  ["Estate", 0.038, 0.836, 0.696],
  ["Van", 1.451, 2.122, 0.895],
  ["Saloon", 0.038, 0.836, 0.696],
  ["SUV", 0.41, 1.07, 0.728],
  ["Coupe", -0.037, 0.768, 0.676],
] as const)("the realistic %s", (name, top, bottom, width) => {
  const shape = measuresOf(name);
  let model: Object3D;

  beforeAll(async () => {
    const file = readFileSync(
      join(process.cwd(), "src/assets/vehicles/3d", name.toLowerCase() + ".glb"),
    );
    expect(file.length).toBeLessThanOrEqual(1024 * 1024);
    const bytes = new Uint8Array(file).buffer;
    const gltf = await new GLTFLoader().parseAsync(bytes, "");
    if (name === "SUV") {
      expect(gltf.asset.extras).toMatchObject({
        sources: [
          { author: "Mint", license: "CC0", source: MODELS.SUV.bodySource },
          { author: "vinish.dev", license: "CC BY 4.0", title: MODELS.SUV.title },
        ],
      });
    }
    if (name === "Van")
      expect(gltf.asset.extras).toMatchObject({
        sources: [
          { author: "Mint", license: "CC0", source: MODELS.Van.bodySource },
          { author: "Tevy", license: "CC0", source: MODELS.Van.partsSource },
        ],
      });
    if (name === "Estate")
      expect(gltf.asset.extras).toMatchObject({
        author: "vinish.dev",
        license: "CC BY 4.0",
        title: MODELS.Estate.title,
      });
    model = gltf.scene;
  });

  const partFor = (zone: string, label: string) =>
    partGeometry(model, zone, label, placeOf(zone, label), MODELS[name]);
  const boxOf = (geometry: BufferGeometry | null) => {
    expect(geometry).not.toBeNull();
    geometry!.computeBoundingBox();
    return geometry!.boundingBox!;
  };

  it.each(examples)("reads $text ($type) in $zone", (example) => {
    const { text, zone, side, end, highlight } = example;
    const place = placeOf(zone, text);
    expect(place).toEqual({ side, end });
    const item = { zone, label: text, place, number: 1 };
    const { position } = pinAnchor(name, item);
    expect(position.every(Number.isFinite)).toBe(true);
    if (end === "front") expect(position[0]).toBeGreaterThan(0);
    if (end === "rear") expect(position[0]).toBeLessThan(0);
    if (side === "nearside") expect(position[2]).toBeLessThan(0);
    if (side === "offside") expect(position[2]).toBeGreaterThan(0);
    if (side === "both" || !side) expect(position[2]).toBe(0);
    if (!side && zone.endsWith("brakes")) {
      expect(placeNotes([item]).join(" ")).toContain("does not give the side");
    }
    const geometry = partFor(zone, text);
    // The van has no separate pads, springs or exhaust. Keep the pin without a glow.
    if (
      highlight === null ||
      (name === "Van" && ["Pad", "Spring", "Exhaust"].includes(highlight))
    ) {
      expect(geometry).toBeNull();
      return;
    }
    expect(realPartFor(zone, text, MODELS[name])?.materials).toContain(highlight);
    const box = boxOf(geometry);
    expect(box.isEmpty()).toBe(false);
    if (side === "nearside" || side === "both") expect(box.min.z).toBeLessThan(0);
    if (side === "offside" || side === "both") expect(box.max.z).toBeGreaterThan(0);
    if (side === "nearside") expect(box.max.z).toBeLessThanOrEqual(0);
    if (side === "offside") expect(box.min.z).toBeGreaterThanOrEqual(0);
    if (side && end === "front") expect(box.min.x).toBeGreaterThan(0);
    if (side && end === "rear") expect(box.max.x).toBeLessThan(0);
    geometry?.dispose();
  });

  it("keeps a rear exhaust leak at the rear", () => {
    const zone = "exhaust_emissions";
    const label = "Rear exhaust leaking";
    const anchor = pinAnchor(name, { zone, label, place: placeOf(zone, label) });
    expect(anchor.position[0]).toBeLessThan(0);
    expect(anchor.faces).toBe("rear");
    const glow = partFor(zone, label);
    if (name === "Van") expect(glow).toBeNull();
    else expect(glow).not.toBeNull();
    glow?.dispose();
  });

  it("keeps both bumpers in frame through a full turn at 600 by 400", () => {
    // Each point follows a circle during a horizontal turn. The camera must see
    // the tangent to the largest circle, even at the wide layout's lower limit.
    model.updateMatrixWorld(true);
    const v = new Vector3();
    let radius = 0;
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const vertices = o.geometry.getAttribute("position");
      for (let i = 0; i < vertices.count; i++) {
        v.fromBufferAttribute(vertices, i).applyMatrix4(o.matrixWorld).applyMatrix4(MODEL_TO_CAR);
        radius = Math.max(radius, Math.hypot(v.x, v.z));
      }
    });
    const halfAngle = Math.atan(Math.tan((16 * Math.PI) / 180) * 1.5);
    expect(cameraDistance(shape, 1.5) * Math.sin(halfAngle)).toBeGreaterThan(radius);
  });

  it.each([0.75, 1.15, 1.5])("keeps the car inside the top and bottom at tilt %s", (angle) => {
    const up = Math.cos(angle);
    const along = Math.sin(angle);
    const distance = cameraDistance(shape, 1.5, up);
    const centre = roofHeight(shape) * 0.45;
    const v = new Vector3();
    let limit = 0;
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const vertices = o.geometry.getAttribute("position");
      for (let i = 0; i < vertices.count; i++) {
        v.fromBufferAttribute(vertices, i).applyMatrix4(o.matrixWorld).applyMatrix4(MODEL_TO_CAR);
        // During a turn the point comes nearest and goes furthest at opposite ends of its circle.
        const radius = Math.hypot(v.x, v.z);
        const y = v.y - centre;
        for (const x of [radius, -radius]) {
          const depth = distance - x * along - y * up;
          limit = Math.max(limit, Math.abs(y * along - x * up) / depth);
        }
      }
    });
    expect(limit).toBeLessThan(Math.tan((16 * Math.PI) / 180));
  });

  if (name === "SUV") {
    it("has four separate pulls, recessed lamp units and transparent windows", () => {
      let pulls = 0;
      const panes = new Set<string>();
      model.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        if (o.material.name.startsWith("Handle_")) pulls++;
        if (["Glass", "Windscreen"].includes(o.material.name)) {
          expect(o.material.transparent).toBe(true);
          panes.add(o.material.name);
        }
      });
      expect(pulls).toBe(4);
      expect(panes.size).toBe(2);
      const headlamp = boxOf(partFor("front_lights", "Nearside headlamp damaged"));
      expect(headlamp.min.x).toBeGreaterThan(1.65);
      expect(headlamp.max.z).toBeLessThan(-0.4);
    });

    it("faces both halves of the grille and light strip outwards", () => {
      const found = new Set<string>();
      model.traverse((o) => {
        if (!(o instanceof Mesh) || !["Pattern", "TailLight"].includes(o.material.name)) return;
        found.add(o.material.name);
        const points = o.geometry.getAttribute("position");
        const ids = o.geometry.getIndex()!;
        const vertex = (i: number) => new Vector3().fromBufferAttribute(points, ids.getX(i));
        for (let i = 0; i < ids.count; i += 3) {
          const a = vertex(i);
          const face = vertex(i + 1)
            .sub(a)
            .cross(vertex(i + 2).sub(a));
          expect(face.z * (o.material.name === "Pattern" ? 1 : -1)).toBeGreaterThan(0);
        }
      });
      expect(found.size).toBe(2);
    });

    it("has a compact crossover profile and a sloping tailgate", () => {
      // The approved Mint body is scaled uniformly from its wheelbase.
      const car = new Box3().setFromObject(model, true).applyMatrix4(MODEL_TO_CAR);
      expect(car.max.x - car.min.x).toBeCloseTo(4.4, 1);
      expect(car.max.y - car.min.y).toBeCloseTo(1.76, 1);
      expect(shape.frontAxle - shape.rearAxle).toBeCloseTo(2.662, 2);
      let rearAtRoof = 0;
      const quarterWindow = new Box3();
      model.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const vertices = o.geometry.getAttribute("position");
        const v = new Vector3();
        for (let i = 0; i < vertices.count; i++) {
          v.fromBufferAttribute(vertices, i).applyMatrix4(o.matrixWorld).applyMatrix4(MODEL_TO_CAR);
          // Sample the side glass above the rear axle, away from the tailgate.
          if (o.material.name === "Glass" && Math.abs(v.x - shape.rearAxle) < 0.12 && v.z > 0.5)
            quarterWindow.expandByPoint(v);
          // The roof itself. The lining under it once reached further back, above the roof (#463).
          if (o.material.name === "Paint_Pearl" && v.y > 1.59)
            rearAtRoof = Math.min(rearAtRoof, v.x);
        }
      });
      expect(rearAtRoof - car.min.x).toBeCloseTo(0.415, 2);
      expect(rearAtRoof).toBeLessThan(-1);
      expect(quarterWindow.isEmpty()).toBe(false);
      expect(quarterWindow.min.y).toBeGreaterThan(1.3);
      expect(quarterWindow.max.y - quarterWindow.min.y).toBeLessThan(0.3);
    });
  }

  it("keeps the rear glass pin on the window or solid rear doors", () => {
    const glass = new Box3();
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!(o instanceof Mesh) || o.material.name !== "Glass") return;
      const vertices = o.geometry.getAttribute("position");
      const v = new Vector3();
      for (let i = 0; i < vertices.count; i++) {
        v.fromBufferAttribute(vertices, i).applyMatrix4(o.matrixWorld).applyMatrix4(MODEL_TO_CAR);
        if (v.x < 0 && Math.abs(v.z) < 0.15) glass.expandByPoint(v);
      }
    });
    if (name === "Van") {
      // Both rear doors are solid. Keep the item at the doors without inventing glass.
      expect(glass.isEmpty()).toBe(true);
      expect(
        anchorFor("rear_glass", placeOf("rear_glass", "Rear window"), name).position[0],
      ).toBeCloseTo(-shape.halfLength, 1);
      return;
    }
    expect(glass.isEmpty()).toBe(false);
    const pin = anchorFor("rear_glass", placeOf("rear_glass", "Rear window"), name);
    expect(new Vector3(...pin.position).distanceTo(glass.getCenter(new Vector3()))).toBeLessThan(
      0.04,
    );
  });

  it("is right-hand drive, and its measurements match the file", () => {
    model.updateMatrixWorld(true);
    const wheel = new Box3()
      .setFromObject(model.getObjectByName("Steering_Wheel")!)
      .applyMatrix4(MODEL_TO_CAR);
    expect(wheel.min.z).toBeGreaterThan(0);
    const car = new Box3().setFromObject(model).applyMatrix4(MODEL_TO_CAR);
    expect(Math.max(car.max.x, -car.min.x)).toBeCloseTo(shape.halfLength, 1);
    const front = boxOf(partFor("front_left_tyre", "Nearside front tyre worn"));
    const rear = boxOf(partFor("rear_right_tyre", "Offside rear tyre worn"));
    expect((front.max.x + front.min.x) / 2).toBeCloseTo(shape.frontAxle, 2);
    expect((rear.max.x + rear.min.x) / 2).toBeCloseTo(shape.rearAxle, 2);
    expect(front.max.y / 2).toBeCloseTo(shape.wheelRadius, 2);
    expect(rear.max.y / 2).toBeCloseTo(shape.rearWheelRadius ?? shape.wheelRadius, 2);
    expect(car.min.x).toBeCloseTo(-shape.halfLength, 1);
    expect(car.max.y).toBeCloseTo(shape.cabin.base + shape.cabin.height + 0.035, 1);
  });

  it.each([
    ["front_left_brake", "Nearside front brake disc worn"],
    ["front_right_brake", "Offside front brake pad worn"],
    ["rear_left_brake", "Nearside rear brake pad worn"],
    ["front_left_brake", "Nearside front calliper sticking"],
    ["rear_right_brake", "Offside rear caliper seized"],
    ["exhaust_emissions", "Exhaust has a minor leak"],
    ["exhaust_emissions", "Rear exhaust has a minor leak"],
    ["rear_right_tyre", "Offside rear tyre worn"],
    ["front_lights", "Offside headlamp aim too low"],
    ["mirrors", "Nearside mirror glass cracked"],
    ["rear_left_suspension", "Nearside rear coil spring corroded"],
    ["front_right_suspension", "Offside front shock absorber leaking"],
    ["windscreen", "Windscreen damaged"],
  ])("places the pin inside the bounds of %s for %s", (zone, label) => {
    const anchor = pinAnchor(name, { zone, label, place: placeOf(zone, label) });
    if (name === "Van" && /pad|exhaust|spring|shock absorber/i.test(label)) {
      expect(partFor(zone, label)).toBeNull();
      expect(anchor.position.every(Number.isFinite)).toBe(true);
      // This exhaust text gives no end, so its pin is in the middle.
      const end = label.startsWith("Exhaust") ? 0 : zone.startsWith("front") ? 1 : -1;
      expect(Math.sign(anchor.position[0])).toBe(end);
      return;
    }
    expect(boxOf(partFor(zone, label)).containsPoint(new Vector3(...anchor.position))).toBe(true);
  });

  it("has blank plates and the materials used to paint this body", () => {
    const meshes = new Map<string, Mesh>();
    model.traverse((o) => {
      if (o instanceof Mesh) meshes.set(o.material.name, o);
    });
    expect(meshes.has(MODELS[name].paint)).toBe(true);
    for (const [plate, sign] of [
      ["Plate_Front", 1],
      ["Plate_Rear", -1],
    ] as const) {
      const mesh = meshes.get(plate)!;
      if (!(mesh.material instanceof MeshStandardMaterial)) throw new Error(plate);
      expect(mesh.material.map).toBeNull();
      expect(mesh.material.color.toArray()).toEqual(
        sign === 1 ? [0.9, 0.91, 0.88] : [0.89, 0.54, 0.03],
      );
      const box = new Box3().setFromObject(mesh).applyMatrix4(MODEL_TO_CAR);
      expect(box.max.z - box.min.z).toBeGreaterThan(3 * (box.max.y - box.min.y));
      expect(sign === 1 ? box.min.x : -box.max.x).toBeGreaterThan(1.8);
    }
  });

  it("keeps room for a mirror without an axle and for both named discs", () => {
    const anchors = (zone: string, label: string) =>
      highlightAnchors(name, { zone, label, place: placeOf(zone, label) });
    const mirror = anchors("mirrors", "Offside mirror glass cracked");
    expect(mirror).toHaveLength(1);
    expect(mirror[0]?.position[2]).toBeGreaterThan(0);
    const discs = anchors("front_brakes", "Nearside and offside front brake disc worn");
    expect(discs.map((point) => Math.sign(point.position[2]))).toEqual([-1, 1]);
    expect(anchors("front_brakes", "Front brake disc worn")).toEqual([]);
    expect(anchors("front_brakes", "Offside front brake hose damaged")).toEqual([]);
  });

  it("keeps a missing part unlit", () => {
    expect(
      partGeometry(
        new Group(),
        "front_left_brake",
        "Nearside front brake disc worn",
        { side: "nearside", end: "front" },
        MODELS[name],
      ),
    ).toBeNull();
  });

  it("lights up one brake disc, on the wheel the MOT text names", () => {
    const box = boxOf(partFor("front_left_brake", "Nearside front brake disc worn"));
    expect(box.min.x).toBeGreaterThan(shape.frontAxle - 0.25);
    expect(box.max.x).toBeLessThan(shape.frontAxle + 0.25);
    expect(box.max.z).toBeLessThan(0);
    expect(boxOf(partFor("rear_right_tyre", "Offside rear tyre worn")).min.z).toBeGreaterThan(0);
    expect(boxOf(partFor("rear_right_tyre", "Offside rear tyre worn")).max.x).toBeLessThan(0);
  });

  it.each([
    ["front_left_brake", "Nearside front brake caliper seized", -1],
    ["front_right_brake", "Offside front brake caliper seized", 1],
  ])("lights up the caliper in the wheel and nothing on the nose: %s", (zone, label, side) => {
    const box = boxOf(partFor(zone, label));
    expect(box.max.x).toBeLessThan(shape.frontAxle + shape.wheelRadius);
    expect(Math.min(Math.abs(box.min.z), Math.abs(box.max.z))).toBeGreaterThan(0.6);
    expect(Math.sign(box.min.z)).toBe(side);
  });

  it("lights up both sides when the text says both", () => {
    const box = boxOf(
      partFor(
        "front_brakes",
        name === "Van"
          ? "Front brake discs worn both"
          : "Front brake pads wearing thin both (1.1.13)",
      ),
    );
    expect(box.min.z).toBeLessThan(0);
    expect(box.max.z).toBeGreaterThan(0);
  });

  it.each([
    ["front_brakes", "Front brake pads wearing thin"],
    ["tyres", "Nearside tyre worn close to the legal limit"],
    ["front_left_brake", "Nearside front brake hose deteriorated"],
    ["windscreen", "Windscreen wiper does not clear the windscreen"],
    ["general", "Offside front seat belt frayed"],
    ["front_left_brake", "Nearside front brake hose to caliper ferrule corroded"],
    ["front_left_brake", "Nearside front brake disc back plate corroded"],
    ["front_left_brake", "Nearside front brake disc splash shield insecure"],
    ["front_left_tyre", "Nearside front tyre pressure monitoring system warning lamp on"],
    ["front_left_tyre", "Nearside front tyre valve stem damaged"],
    ["rear_left_suspension", "Nearside rear suspension spring mounting prescribed area corroded"],
    ["rear_left_suspension", "Nearside rear spring seat corroded"],
    ["rear_left_suspension", "Nearside rear shock absorber bush worn"],
    ["front_lights", "Offside headlamp washer not working"],
    ["front_lights", "Offside headlamp levelling device not working"],
    ["exhaust_emissions", "Exhaust emissions carbon monoxide content exceeds limit"],
    ["exhaust_emissions", "Exhaust mounting insecure"],
    ["exhaust_emissions", "Exhaust gas reading exceeds limit"],
    ["exhaust_emissions", "Exhaust gas analysis failed"],
    ["exhaust_emissions", "Exhaust gas opacity too high"],
    ["exhaust_emissions", "Exhaust joint spring missing"],
    ["exhaust_emissions", "Exhaust heat shield insecure"],
    ["exhaust_emissions", "Exhaust hanger broken"],
    ["exhaust_emissions", "Exhaust rubber missing"],
    ["exhaust_emissions", "Exhaust mount cracked"],
    ["exhaust_emissions", "Exhaust gas recirculation valve leaking"],
  ])("lights up nothing for %s: %s", (zone, label) => {
    expect(partFor(zone, label)).toBeNull();
  });

  it("puts the windscreen pin on the sloping glass itself", () => {
    const label = "Windscreen damaged";
    const coords = partFor("windscreen", label)!.getAttribute("position");
    const point = new Vector3(
      ...pinAnchor(name, { zone: "windscreen", label, place: placeOf("windscreen", label) })
        .position,
    );
    const triangle = new Triangle();
    const closest = new Vector3();
    let distance = Infinity;
    for (let i = 0; i < coords.count; i += 3) {
      triangle.a.fromBufferAttribute(coords, i);
      triangle.b.fromBufferAttribute(coords, i + 1);
      triangle.c.fromBufferAttribute(coords, i + 2);
      triangle.closestPointToPoint(point, closest);
      distance = Math.min(distance, point.distanceTo(closest));
    }
    expect(distance).toBeLessThan(0.005);
  });

  it("lights up the whole windscreen and none of the side windows", () => {
    const lit = partFor("windscreen", "Windscreen has damage to an area less than a 40mm circle");
    const box = boxOf(lit);
    expect(box.min.x).toBeCloseTo(top, 2);
    expect(box.max.x).toBeCloseTo(bottom, 2);
    expect(box.max.z).toBeCloseTo(width, 2);
    expect(box.min.z).toBeCloseTo(-width, 2);
    let triangles = 0;
    model.traverse((object) => {
      if (object instanceof Mesh && object.material.name === "Windscreen") {
        triangles += object.geometry.getIndex()!.count / 3;
      }
    });
    expect(triangles).toBeGreaterThan(0);
    expect(lit!.getAttribute("position").count / 3).toBe(triangles);
  });

  it.each([
    ["exhaust_emissions", "Exhaust has a minor leak of exhaust gases", null],
    ["front_lights", "Offside headlamp aim too low", "front"],
    ["rear_left_suspension", "Nearside rear coil spring corroded", "rear"],
    ["mirrors", "Offside mirror glass cracked", "front"],
  ])("finds the part for %s: %s", (zone, label, end) => {
    if (name === "Van" && /exhaust|spring/i.test(label)) {
      expect(partFor(zone, label)).toBeNull();
      return;
    }
    const box = boxOf(partFor(zone, label));
    if (end === "front") expect(box.min.x).toBeGreaterThan(-0.05);
    if (end === "rear") expect(box.max.x).toBeLessThan(0);
    if (label.startsWith("Offside")) expect(box.min.z).toBeGreaterThan(0);
    if (label.startsWith("Nearside")) expect(box.max.z).toBeLessThan(0);
  });
});
