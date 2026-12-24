import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Box3, Mesh, type BufferGeometry, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { placeOf } from "./place";
import { MODEL_TO_CAR, partGeometry } from "./realParts";
import { measuresOf } from "./shapes";

const shape = measuresOf("Hatchback");
let model: Object3D;

beforeAll(async () => {
  const file = readFileSync(join(process.cwd(), "src/assets/vehicles/3d/hatchback.glb"));
  const bytes = new Uint8Array(file).buffer;
  model = (await new GLTFLoader().parseAsync(bytes, "")).scene;
});

const partFor = (zone: string, label: string) =>
  partGeometry(model, zone, label, placeOf(zone, label));
const boxOf = (geometry: BufferGeometry | null) => {
  expect(geometry).not.toBeNull();
  geometry!.computeBoundingBox();
  return geometry!.boundingBox!;
};

describe("the realistic hatchback", () => {
  it("is right-hand drive, and its measurements match the file", () => {
    model.updateMatrixWorld(true);
    const wheel = new Box3()
      .setFromObject(model.getObjectByName("Steering_Wheel")!)
      .applyMatrix4(MODEL_TO_CAR);
    expect(wheel.min.z).toBeGreaterThan(0);
    const car = new Box3().setFromObject(model).applyMatrix4(MODEL_TO_CAR);
    expect(car.max.x).toBeCloseTo(shape.halfLength, 1);
    expect(car.min.x).toBeCloseTo(-shape.halfLength, 1);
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
    const box = boxOf(partFor("front_brakes", "Front brake pads wearing thin both (1.1.13)"));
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
  ])("lights up nothing for %s: %s", (zone, label) => {
    expect(partFor(zone, label)).toBeNull();
  });

  it("lights up the whole windscreen and none of the side windows", () => {
    const lit = partFor("windscreen", "Windscreen has damage to an area less than a 40mm circle");
    const box = boxOf(lit);
    expect(box.min.x).toBeCloseTo(-0.08, 1);
    expect(box.max.x).toBeCloseTo(0.86, 1);
    // The side windows reach 0.78 from the middle of the car, the windscreen only 0.69.
    expect(box.max.z).toBeLessThan(0.72);
    expect(box.min.z).toBeGreaterThan(-0.72);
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
    const box = boxOf(partFor(zone, label));
    if (end === "front") expect(box.min.x).toBeGreaterThan(-0.05);
    if (end === "rear") expect(box.max.x).toBeLessThan(0);
    if (label.startsWith("Offside")) expect(box.min.z).toBeGreaterThan(0);
    if (label.startsWith("Nearside")) expect(box.max.z).toBeLessThan(0);
  });
});
