import { describe, expect, it } from "vitest";
import { VEHICLE_ARCHETYPES } from "@/lib/vehicles/vehicleAssets";
import { anchorFor, isOutOfSight } from "./anchors";
import { buildCar } from "./carShape";
import { paintFor } from "./paint";
import { layoutPins, PIN_GAP } from "./pinLayout";
import { placeNotes, placeOf } from "./place";
import { CAR_SHAPES, measuresOf, roofHeight, type DrawnArchetype } from "./shapes";

const DRAWN = Object.keys(CAR_SHAPES) as DrawnArchetype[];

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
    expect(paintFor(" blue ", "SUV")).toBe("#679bc0");
    expect(paintFor("BLUE", "Coupe")).toBe(paintFor("BLUE"));
    expect(paintFor("RED", "SUV")).toBe(paintFor("RED"));
    expect(paintFor(null, "SUV")).toBeNull();
    expect(paintFor("blue ")).toBe(paintFor("BLUE"));
    expect(paintFor("BLUE")).not.toBeNull();
    expect(paintFor("UNKNOWN")).toBeNull();
    expect(paintFor(null)).toBeNull();
  });

  it.each(DRAWN)("builds a %s of the right size with no broken points", (name) => {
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
    const shape = measuresOf(name);
    expect(anchorFor("front_left_brake", placeOf("front_left_brake", ""), name).position[0]).toBe(
      shape.frontAxle,
    );
    expect(anchorFor("rear_left_brake", placeOf("rear_left_brake", ""), name).position[0]).toBe(
      shape.rearAxle,
    );
    for (const zone of ZONES) {
      for (const side of ["nearside", "offside", null] as const) {
        const [x, y, z] = anchorFor(zone, { ...placeOf(zone, ""), side }, name).position;
        expect(Math.abs(x)).toBeLessThanOrEqual(shape.halfLength);
        expect(Math.abs(z)).toBeLessThan(shape.halfWidth + 0.15);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(roofHeight(shape));
        if (side === null) expect(Math.abs(z)).toBe(0);
      }
    }
  });

  it.each([
    ["front_lights", "Offside headlamp aim too low", "offside", "front"],
    ["front_lights", "Nearside Front Headlamp not working", "nearside", "front"],
    ["front_lights", "Headlamp beam kicks up to the right", null, "front"],
    ["front_lights", "Nearside headlamp beam too far to the right", "nearside", "front"],
    ["front_lights", "Nearside indicator not working", "nearside", null],
    ["front_lights", "O/S/R indicator not working", "offside", "rear"],
    ["rear_lights", "Stop lamp not working", null, "rear"],
    ["mirrors", "O/S mirror glass missing", "offside", null],
    ["chassis_underbody", "Right sill corroded", "offside", null],
    ["tyres", "nsf tyre worn", "nearside", "front"],
    ["tyres", "N.S.F tyre worn", "nearside", "front"],
    ["tyres", "N/S/R tyre worn", "nearside", "rear"],
    ["front_brakes", "Near-side front brake pad thin", "nearside", "front"],
    ["front_brakes", "Off side front brake pad thin", "offside", "front"],
    ["front_brakes", "Front n/side brake pad thin", "nearside", "front"],
    ["front_brakes", "Front brake pads wearing thin", null, "front"],
    ["front_brakes", "Nearside and offside front brake discs worn", "both", "front"],
    ["front_right_brake", "Front brakes pull to the right", null, "front"],
    ["front_right_suspension", "Front suspension upright worn", null, "front"],
    ["front_left_brake", "Front brake pads only 3mm left", null, "front"],
    ["rear_left_brake", "Only 2mm left rear brake pads", null, "rear"],
    ["front_lights", "Headlamp aims too far to the offside", null, "front"],
    ["front_lights", "Nearside headlamp beam too far to the offside", "nearside", "front"],
    ["chassis_underbody", "Corrosion to offside rear sill", "offside", "rear"],
    ["front_left_tyre", "Front left tyre worn", "nearside", "front"],
    ["rear_right_tyre", "Right-hand rear tyre worn", "offside", "rear"],
    [
      "front_tyres",
      "Front Tyre worn close to legal limit/worn on edge both (5.2.3 (e))",
      "both",
      "front",
    ],
    ["front_brakes", "Front Brake pad(s) wearing thin both (1.1.13 (a) (ii))", "both", "front"],
    ["front_tyres", "Both front tyres worn", "both", "front"],
    ["tyres", "Tyres worn on both front and rear", null, null],
    ["rear_tyres", "Rear tyre worn on both edges", null, "rear"],
    ["brakes", "Front and rear brake discs worn", null, null],
    ["rear_right_tyre", "Tyre worn close to legal limit", null, "rear"],
  ])("reads where %s is from %s", (zone, text, side, end) => {
    expect(placeOf(zone, text)).toEqual({ side, end });
  });

  it("puts an offside lamp on the offside and never invents a side or an axle", () => {
    const at = (zone: string, text: string) =>
      anchorFor(zone, placeOf(zone, text), "Hatchback").position;
    expect(at("front_lights", "Offside headlamp aim too low")[2]).toBeGreaterThan(0);
    expect(at("front_lights", "Nearside headlamp aim too low")[2]).toBeLessThan(0);
    expect(at("front_lights", "Nearside indicator not working")[0]).toBe(0);
    expect(at("front_lights", "Offside rear indicator not working")[0]).toBeLessThan(-1);
    expect(at("tyres", "N/S/F tyre worn")[0]).toBeGreaterThan(1);
    expect(at("brakes", "Brake disc worn")[0]).toBe(0);
    expect(at("front_brakes", "Nearside and offside front brake discs worn")[2]).toBe(0);
    expect(at("general", "Rear bumper insecure")[0]).toBeLessThan(0);
    expect(at("chassis_underbody", "Offside rear sill corroded")[0]).toBeLessThan(0);
    expect(at("chassis_underbody", "Sill corroded")[0]).toBe(0);
    expect(at("something new", "")).toEqual(at("general", ""));
  });

  it("knows which items cannot be seen from the front nearside or from the rear", () => {
    const hidden = (zone: string, camera: { x: number; z: number }, text = "") =>
      isOutOfSight(anchorFor(zone, placeOf(zone, text), "Hatchback"), camera);
    const front = { x: 4, z: -4 };
    const rear = { x: -5, z: -0.5 };
    expect(hidden("front_left_brake", front, "Nearside front brake disc worn")).toBe(false);
    expect(hidden("front_right_brake", front, "Offside front brake disc worn")).toBe(true);
    expect(hidden("rear_glass", front)).toBe(true);
    expect(hidden("windscreen", front)).toBe(false);
    expect(hidden("front_brakes", front)).toBe(false);
    expect(hidden("front_brakes", rear)).toBe(true);
    expect(hidden("front_left_brake", rear, "Nearside front brake disc worn")).toBe(true);
    expect(hidden("rear_brakes", rear)).toBe(false);
    expect(hidden("general", rear, "Rear bumper insecure")).toBe(false);
    expect(hidden("chassis_underbody", front)).toBe(true);
  });

  it("says which details the MOT text leaves out", () => {
    const notes = (...items: [zone: string, label: string][]) =>
      placeNotes(
        items.map(([zone, label], i) => ({
          number: i + 1,
          zone,
          label,
          place: placeOf(zone, label),
        })),
      );
    expect(notes(["front_left_brake", "Nearside front brake disc worn"])).toEqual([]);
    expect(notes(["windscreen", "Windscreen chipped"])).toEqual([]);
    expect(
      notes(
        ["mirrors", "Interior mirror insecure"],
        ["rear_lights", "Centre Stop lamp not working"],
        ["rear_lights", "Number plate lamp not working"],
      ),
    ).toEqual([]);
    expect(
      notes(
        ["chassis_underbody", "Sill corroded"],
        ["front_brakes", "Nearside and offside front brake discs worn"],
        ["brakes", "Brake disc worn"],
      ),
    ).toEqual([
      "The MOT text does not give the side for items 1 and 3.",
      "The MOT text names both sides for item 2.",
      "The MOT text does not say front or rear for item 3, or names both.",
      "Those pins are in the middle.",
    ]);
  });

  it("keeps every button clear of the selected part on a phone", () => {
    const part = { left: 140, top: 174 };
    const pins = layoutPins([part, part], { width: 324, height: 260 }, [part]);
    expect(pins).toHaveLength(2);
    for (const pin of pins)
      expect(Math.hypot(pin.left - part.left, pin.top - part.top)).toBeGreaterThanOrEqual(PIN_GAP);
  });

  it("keeps a central both-sides pin clear of both discs on a phone", () => {
    const discs = [
      { left: 153, top: 168 },
      { left: 87, top: 155 },
    ];
    const [pin] = layoutPins([{ left: 117, top: 161 }], { width: 324, height: 260 }, discs);
    for (const disc of discs)
      expect(Math.hypot(pin!.left - disc.left, pin!.top - disc.top)).toBeGreaterThanOrEqual(
        PIN_GAP,
      );
  });

  it("keeps six pins apart and on the stage on a phone, from every direction", () => {
    const stage = { width: 308, height: 260 };
    for (let start = 0; start < ZONES.length; start += 1) {
      for (let turn = 0; turn < 8; turn += 1) {
        const angle = (turn * Math.PI) / 4;
        const wanted = Array.from({ length: 6 }, (_, i) => {
          const zone = ZONES[(start + (i % 3)) % ZONES.length]!;
          const [x, y, z] = anchorFor(
            zone,
            { ...placeOf(zone, ""), side: i % 2 ? "offside" : "nearside" },
            "Van",
          ).position;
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
    expect(roofHeight(CAR_SHAPES.Van)).toBeGreaterThan(roofHeight(measuresOf("SUV")));
    expect(roofHeight(measuresOf("SUV"))).toBeGreaterThan(roofHeight(measuresOf("Hatchback")));
    expect(roofHeight(measuresOf("Coupe"))).toBeLessThan(roofHeight(measuresOf("Saloon")));
    expect(CAR_SHAPES.Estate.halfLength).toBeGreaterThan(measuresOf("Hatchback").halfLength);
  });

  it.each(DRAWN)("gives the %s a white front plate and a yellow rear plate", (name) => {
    const parts = buildCar(name);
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
