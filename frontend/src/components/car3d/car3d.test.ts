import { describe, expect, it } from "vitest";
import { VEHICLE_ARCHETYPES } from "@/lib/vehicles/vehicleAssets";
import { anchorFor, isBehind, sideOf } from "./anchors";
import { buildCar } from "./carShape";
import { paintFor } from "./paint";
import { layoutPins, PIN_GAP } from "./pinLayout";
import { CAR_SHAPES, roofHeight } from "./shapes";

const ZONES = [
  "front_left_brake",
  "rear_right_tyre",
  "rear_left_suspension",
  "front_lights",
  "rear_lights",
  "windscreen",
  "rear_glass",
  "mirrors",
  "engine_bay",
  "chassis_underbody",
  "exhaust_emissions",
  "general",
];

describe("3D cars", () => {
  it("uses the DVLA colour and never guesses an unknown one", () => {
    expect(paintFor("blue ")).toBe(paintFor("BLUE"));
    expect(paintFor("BLUE")).not.toBeNull();
    expect(paintFor("UNKNOWN")).toBeNull();
    expect(paintFor(null)).toBeNull();
  });

  it.each(VEHICLE_ARCHETYPES)("builds a %s of the right size with no broken points", (name) => {
    const shape = CAR_SHAPES[name];
    let length = 0;
    let height = 0;
    for (const { geometry } of buildCar(name)) {
      const values = Array.from(geometry.getAttribute("position").array);
      expect(values.every(Number.isFinite)).toBe(true);
      length = Math.max(length, ...values.filter((_, i) => i % 3 === 0).map(Math.abs));
      height = Math.max(height, ...values.filter((_, i) => i % 3 === 1));
    }
    expect(Math.abs(length - shape.halfLength)).toBeLessThan(0.08);
    expect(height).toBeCloseTo(roofHeight(shape), 1);
  });

  it.each(VEHICLE_ARCHETYPES)("keeps every MOT item on a %s", (name) => {
    const shape = CAR_SHAPES[name];
    expect(anchorFor("front_left_brake", "nearside", name).position[0]).toBe(shape.frontAxle);
    expect(anchorFor("rear_left_brake", "nearside", name).position[0]).toBe(shape.rearAxle);
    for (const zone of ZONES) {
      for (const side of ["nearside", "offside", null] as const) {
        const [x, y, z] = anchorFor(zone, side, name).position;
        expect(Math.abs(x)).toBeLessThanOrEqual(shape.halfLength);
        expect(Math.abs(z)).toBeLessThan(shape.halfWidth + 0.15);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(roofHeight(shape));
        if (side === null) expect(Math.abs(z)).toBe(0);
      }
    }
  });

  it.each([
    ["front_lights", "Offside headlamp aim too low", "offside"],
    ["front_lights", "Nearside Front Headlamp not working", "nearside"],
    ["mirrors", "O/S mirror glass missing", "offside"],
    ["chassis_underbody", "Right sill corroded", "offside"],
    ["tyres", "nsf tyre worn", "nearside"],
    ["front_brakes", "Front brake pads wearing thin", null],
    ["front_brakes", "Nearside and offside front brake discs worn", null],
    ["rear_right_tyre", "Tyre worn close to legal limit", "offside"],
  ])("reads the side of %s from %s", (zone, text, side) => {
    expect(sideOf(zone, text)).toBe(side);
  });

  it("puts an offside lamp on the offside and never invents a side or an axle", () => {
    expect(anchorFor("front_lights", "offside", "Hatchback").position[2]).toBeGreaterThan(0);
    expect(anchorFor("front_lights", "nearside", "Hatchback").position[2]).toBeLessThan(0);
    expect(anchorFor("brakes", null, "Hatchback").position[0]).toBe(0);
    expect(anchorFor("something new", null, "SUV")).toEqual(anchorFor("general", null, "SUV"));
  });

  it("knows which items are behind the car", () => {
    const frontNearside = { x: 4, z: -4 };
    const behind = (zone: string, side: "nearside" | "offside" | null) =>
      isBehind(anchorFor(zone, side, "Hatchback"), frontNearside);
    expect(behind("front_left_brake", "nearside")).toBe(false);
    expect(behind("front_right_brake", "offside")).toBe(true);
    expect(behind("rear_glass", null)).toBe(true);
    expect(behind("windscreen", null)).toBe(false);
    expect(behind("front_brakes", null)).toBe(false);
  });

  it("keeps six pins apart and on the stage on a phone, from every direction", () => {
    const stage = { width: 308, height: 260 };
    for (let start = 0; start < ZONES.length; start += 1) {
      for (let turn = 0; turn < 8; turn += 1) {
        const angle = (turn * Math.PI) / 4;
        const wanted = Array.from({ length: 6 }, (_, i) => {
          const zone = ZONES[(start + (i % 3)) % ZONES.length]!;
          const [x, y, z] = anchorFor(zone, i % 2 ? "offside" : "nearside", "Van").position;
          const across = x * Math.cos(angle) - z * Math.sin(angle);
          return { left: 154 + across * 62, top: 210 - y * 60 };
        });
        const pins = layoutPins(wanted, stage);
        pins.forEach((pin, i) => {
          expect(pin.left).toBeGreaterThanOrEqual(22);
          expect(pin.left).toBeLessThanOrEqual(stage.width - 22);
          expect(pin.top).toBeGreaterThanOrEqual(22);
          expect(pin.top).toBeLessThanOrEqual(stage.height - 22);
          for (const other of pins.slice(i + 1)) {
            const gap = Math.hypot(pin.left - other.left, pin.top - other.top);
            expect(gap).toBeGreaterThanOrEqual(PIN_GAP - 0.001);
          }
        });
      }
    }
  });

  it("keeps the shapes in proportion to each other", () => {
    expect(roofHeight(CAR_SHAPES.Van)).toBeGreaterThan(roofHeight(CAR_SHAPES.SUV));
    expect(roofHeight(CAR_SHAPES.SUV)).toBeGreaterThan(roofHeight(CAR_SHAPES.Hatchback));
    expect(roofHeight(CAR_SHAPES.Coupe)).toBeLessThan(roofHeight(CAR_SHAPES.Saloon));
    expect(CAR_SHAPES.Estate.halfLength).toBeGreaterThan(CAR_SHAPES.Hatchback.halfLength);
  });

  it("gives every car a white front plate and a yellow rear plate", () => {
    const parts = buildCar("Saloon");
    const plates = (material: string) => parts.filter((part) => part.material === material);
    expect(plates("plate-white").map((part) => part.key)).toEqual([
      "front-plate-nearside",
      "front-plate-offside",
    ]);
    expect(plates("plate-yellow").map((part) => part.key)).toEqual([
      "rear-plate-nearside",
      "rear-plate-offside",
    ]);
  });
});
