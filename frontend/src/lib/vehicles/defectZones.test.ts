import { describe, expect, it } from "vitest";
import { layOutPins, nameSideFor, partNameOf, partSpotFor } from "./defectZones";
import { PICTURE_POINTS } from "./picturePoints";
import { VEHICLE_ARCHETYPES, VEHICLE_MODEL_LIBRARY } from "./vehicleAssets";

const pictures = [...VEHICLE_ARCHETYPES, ...VEHICLE_MODEL_LIBRARY.map(({ key }) => key)];
const van = PICTURE_POINTS.Van!;
const on = (car: string, zone: string, text: string) =>
  partSpotFor("hero", PICTURE_POINTS[car]!, zone, text);

describe("the part each MOT item names", () => {
  it.each(pictures)("has measured points for the %s picture", (key) => {
    const car = PICTURE_POINTS[key];
    expect(car).toBeDefined();
    // The cars face left, so everything at the front is left of everything at the back.
    expect(car!.headlamp[0]).toBeLessThan(car!.frontWheel[0]);
    expect(car!.frontWheel[0]).toBeLessThan(car!.sill[0]);
    expect(car!.sill[0]).toBeLessThan(car!.rearWheel[0]);
    expect(car!.farHeadlamp[0]).toBeLessThan(car!.headlamp[0]);
    expect(car!.mirror[1]).toBeLessThan(car!.headlamp[1]);
  });

  it.each(pictures)("puts nearside brakes on the wheels of the %s", (key) => {
    const [fx, fy] = PICTURE_POINTS[key]!.frontWheel;
    const [rx, ry] = PICTURE_POINTS[key]!.rearWheel;
    expect(on(key, "front_left_brake", "Nearside front brake disc worn")).toEqual({
      x: fx,
      y: fy,
      hidden: false,
    });
    expect(on(key, "rear_left_brake", "Nearside rear brake disc worn")).toEqual({
      x: rx,
      y: ry,
      hidden: false,
    });
  });

  it("points to the projected front hub on the plain hatchback", () => {
    expect(on("Hatchback", "front_left_brake", "Nearside front brake disc worn")).toEqual({
      x: 46,
      y: 81.7,
      hidden: false,
    });
  });

  it.each(pictures)(
    "keeps tyres below the hubs and fog lamps below the headlights on %s",
    (key) => {
      const car = PICTURE_POINTS[key]!;
      expect(on(key, "front_left_tyre", "Nearside front tyre worn")!.y).toBeGreaterThan(
        car.frontWheel[1],
      );
      expect(on(key, "rear_left_tyre", "Nearside rear tyre worn")!.y).toBeGreaterThan(
        car.rearWheel[1],
      );
      const fog = on(key, "front_lights", "Nearside front fog lamp missing")!;
      expect(fog.y).toBeGreaterThan(car.headlamp[1]);
      expect(fog.x).toBeLessThan(car.frontWheel[0]);
    },
  );

  it("tells the two headlamps and the two mirrors apart", () => {
    const near = on("ford-fiesta", "front_lights", "Nearside Headlamp aim too low");
    const far = on("ford-fiesta", "front_lights", "Offside Headlamp aim too low");
    expect(near).toMatchObject({ x: 35, y: 60 });
    expect(far).toMatchObject({ x: 8, y: 55 });
    expect(on("ford-fiesta", "mirrors", "Offside mirror cracked")).toMatchObject({ hidden: true });
    expect(on("ford-fiesta", "mirrors", "Nearside mirror cracked")).toMatchObject({
      x: 64,
      hidden: false,
    });
  });

  it("puts a rear lamp at the back, whatever short code the tester used", () => {
    expect(on("Van", "rear_lights", "N/S/R position lamp out")).toMatchObject({ x: 91 });
    expect(on("Van", "tyres", "N/S/R tyre worn")).toMatchObject({ x: van.rearWheel[0] });
  });

  it.each(pictures)("keeps a front exhaust fault under the front of the %s", (key) => {
    const car = PICTURE_POINTS[key]!;
    const front = on(key, "exhaust_emissions", "Front exhaust leaking")!;
    expect(front.hidden).toBe(true);
    expect(front.x).toBeLessThan(car.sill[0]);
    expect(front.x).toBeGreaterThanOrEqual(car.farFrontWheel[0]);
    expect(on(key, "exhaust_emissions", "Rear exhaust leaking")!.x).toBeGreaterThan(car.sill[0]);
  });

  it("places exhaust faults on the named end of the pipe in the underneath drawing", () => {
    const pipe = (text: string) => partSpotFor("underbody", van, "exhaust_emissions", text)!;
    expect(pipe("Front exhaust mounting defective").x).toBeLessThan(50);
    expect(pipe("Rear exhaust leaking").x).toBeGreaterThan(50);
  });

  it("marks the tyre behind the hatchback bumper as hidden", () => {
    expect(on("Hatchback", "front_right_tyre", "Offside front tyre worn")).toMatchObject({
      hidden: true,
    });
  });

  it("marks parts the car hides", () => {
    expect(on("SUV", "rear_right_brake", "Offside rear brake disc worn")!.hidden).toBe(true);
    expect(on("SUV", "rear_glass", "Rear wiper blade defective")!.hidden).toBe(true);
    expect(on("SUV", "exhaust_emissions", "Exhaust leaking")!.hidden).toBe(true);
  });

  it("gives no place to an item that has none", () => {
    expect(on("SUV", "general", "Nearside front seat belt frayed")).toBeNull();
    expect(on("SUV", "new_zone", "Something else")).toBeNull();
  });

  it("tells the inside mirror from the door mirrors", () => {
    const [x, y] = PICTURE_POINTS.SUV!.windscreen;
    expect(on("SUV", "mirrors", "Rear view mirror insecure")).toMatchObject({ x, y });
    expect(on("SUV", "mirrors", "Offside door rear-view mirror missing")!.x).toBeLessThan(x);
    expect(on("SUV", "mirrors", "Exterior rear view mirror cracked")!.x).toBeGreaterThan(x);
  });

  it("puts only a sill on the sill, and a sub-frame only where a drawing shows it", () => {
    expect(on("SUV", "chassis_underbody", "Nearside sill corroded")).toMatchObject({ x: 69 });
    expect(on("SUV", "chassis_underbody", "Front Sub-frame corroded")).toBeNull();
    expect(
      partSpotFor("front-axle", van, "chassis_underbody", "Front Sub-frame corroded"),
    ).toMatchObject({ x: 50, y: 50 });
  });

  it("keeps a headlamp at the front when the text says centre", () => {
    const text = "Nearside Headlamp beam image centre too high";
    expect(on("ford-fiesta", "front_lights", text)).toMatchObject({ x: 35, y: 60, hidden: false });
  });

  it("puts a high level stop lamp at the top of the back, not in a side lamp", () => {
    const [x, y] = PICTURE_POINTS.SUV!.rearGlass;
    expect(on("SUV", "rear_lights", "High level stop lamp out")).toMatchObject({ x, y });
  });

  it("uses the drawings' own positions, and leaves out what they do not show", () => {
    const at = (view: "front-axle" | "underbody", zone: string, text: string) =>
      partSpotFor(view, van, zone, text);
    expect(at("front-axle", "front_right_brake", "Offside front brake pad thin")!.x).toBe(81.7);
    expect(at("front-axle", "rear_left_brake", "Nearside rear brake pad thin")).toBeNull();
    expect(at("front-axle", "windscreen", "Windscreen chipped")).toBeNull();
    expect(at("underbody", "exhaust_emissions", "Exhaust leaking")).toMatchObject({ y: 50 });
    expect(at("underbody", "chassis_underbody", "Offside sill corroded")!.y).toBe(74.5);
    expect(at("underbody", "mirrors", "Nearside mirror cracked")).toBeNull();
  });
});

describe("pin layout", () => {
  it("leaves a pin on its part when nothing is in the way", () => {
    expect(layOutPins([{ x: 50, y: 50 }], 0.5)).toEqual([{ x: 50, y: 50 }]);
  });

  it.each([0.43, 0.57])("keeps six pins on one part tappable at 270px (height %s)", (ratio) => {
    for (const part of [
      { x: 98, y: 33 },
      { x: 50, y: 76 },
    ]) {
      const pins = layOutPins(Array(6).fill(part), ratio);
      const gaps = pins.flatMap((a, i) =>
        pins.slice(i + 1).map((b) => Math.hypot((a.x - b.x) * 2.7, (a.y - b.y) * 2.7 * ratio)),
      );
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(44);
    }
  });
});

it.each([
  ["front_left_brake", "Front brake"],
  ["rear_right_tyre", "Rear tyre"],
  ["front_lights", "Front lights"],
  ["chassis_underbody", "Underneath"],
])("names %s in plain words, with no side", (zone, name) => {
  expect(partNameOf(zone)).toBe(name);
});

it("names a sill, which the marker points to", () => {
  expect(partNameOf("chassis_underbody", "Nearside Rear Sill corroded")).toBe("Sill");
});

describe("nameSideFor", () => {
  const side = (pin: [number, number], ...others: [number, number][]) =>
    nameSideFor(
      "Front left brake",
      { x: pin[0], y: pin[1] },
      others.map(([x, y]) => ({ x, y })),
      0.56,
    );

  it("puts the name where it stays on the picture", () => {
    expect(side([20, 50])).toBe("right");
    expect(side([85, 50])).toBe("left");
    expect(side([50, 50])).toBe("below");
    expect(side([50, 90])).toBe("above");
  });

  it("never covers another pin, and shows no name when nowhere is free", () => {
    expect(side([20, 50], [50, 50])).toBe(null);
    expect(side([50, 50], [50, 80])).toBe("above");
    expect(side([50, 50], [50, 80], [50, 20])).toBe(null);
  });
});
