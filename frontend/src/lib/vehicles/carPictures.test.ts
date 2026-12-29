// @vitest-environment node
import { createRequire } from "node:module";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { partSpotFor } from "./defectZones";
import { PICTURE_POINTS, type PicturePoints, type Point } from "./picturePoints";

// Reads the real pictures, so a marker that misses the car, or a car that is cut off, fails here.

// Next.js brings sharp, and nothing else here needs it.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");

const fileOf = (key: string) =>
  key === "Hatchback"
    ? "hero-car-cutout"
    : /^[A-Z]/.test(key)
      ? `vehicles/${key.toLowerCase()}`
      : `vehicles/models/${key}`;

interface Picture {
  width: number;
  height: number;
  /** Red, green, blue and alpha at a place in per cent. Outside the picture is transparent. */
  at: (x: number, y: number) => readonly number[];
  pixels: Uint8Array;
}

async function read(name: string): Promise<Picture> {
  const file = join(process.cwd(), "src/assets", `${name}.webp`);
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  return {
    width,
    height,
    pixels: data,
    at: (x, y) => {
      const column = Math.floor((x / 100) * width);
      const row = Math.floor((y / 100) * height);
      if (column < 0 || row < 0 || column >= width || row >= height) return [0, 0, 0, 0];
      const start = (row * width + column) * 4;
      return [...data.subarray(start, start + 4)];
    },
  };
}

const spread = ([r, g, b]: readonly number[]) => Math.max(r!, g!, b!) - Math.min(r!, g!, b!);
const isSilver = (colour: readonly number[]) =>
  colour[3]! > 200 && spread(colour) < 45 && (colour[0]! + colour[1]! + colour[2]!) / 3 > 95;
const isRubber = (colour: readonly number[]) =>
  colour[3]! > 200 && spread(colour) < 45 && (colour[0]! + colour[1]! + colour[2]!) / 3 < 90;
/** The light blue of the bodywork. Lamps, glass, tyres and wheels are not blue. */
const isPaint = ([r, , b, a]: readonly number[]) => a! > 200 && b! - r! > 45;
const isRed = ([r, , b, a]: readonly number[]) => a! > 200 && r! - b! > 30;

/** How much of a small box round a place is like this, from 0 to 1. */
function share(
  { at }: Picture,
  [x, y]: Point,
  like: (colour: readonly number[]) => boolean,
  size = 1,
) {
  let count = 0;
  let all = 0;
  for (let dx = -size; dx <= size; dx += 0.25)
    for (let dy = -size; dy <= size; dy += 0.25) {
      all += 1;
      if (like(at(x + dx, y + dy))) count += 1;
    }
  return count / all;
}

/**
 * The middle of the silver wheel that a point stands on. From the point, it goes to the last silver before the paint or
 * the end of the tyre: left, right, up and down. The point is in the middle when both ways are as long.
 */
function middleOfWheel({ at }: Picture, [x, y]: Point): Point {
  const reach = (across: number, down: number, most: number) => {
    let last = 0;
    for (let step = 0; step <= most; step += 0.1) {
      const colour = at(x + across * step, y + down * step);
      if (isPaint(colour) || colour[3]! < 128) break;
      if (isSilver(colour)) last = step;
    }
    return last;
  };
  return [x + (reach(1, 0, 6) - reach(-1, 0, 6)) / 2, y + (reach(0, 1, 14) - reach(0, -1, 14)) / 2];
}

/** Only silver, grey or black: a spoke or the hub. The paint of the arch next to the wheel is none of these. */
const isOnWheel = (picture: Picture, point: Point) =>
  share(picture, point, (colour) => colour[3]! > 200 && spread(colour) < 45, 0.5) === 1;

const SIDES = ["", "Nearside", "Offside"];
const ENDS = ["", "front", "rear"];
/** Every zone that the API can send with a place on the picture, and words that change the place. */
const FAULTS: readonly (readonly [zone: string, words: string])[] = [
  ...["brake", "tyre", "suspension"].flatMap((part) =>
    ["front_left", "front_right", "rear_left", "rear_right"].map(
      (corner) => [`${corner}_${part}`, `${part} worn`] as const,
    ),
  ),
  ["brakes", "brake pipe corroded"],
  ["tyres", "tyre worn"],
  ["suspension", "suspension arm worn"],
  ["front_lights", "headlamp aim too low"],
  ["front_lights", "fog lamp missing"],
  ["rear_lights", "position lamp out"],
  ["rear_lights", "registration plate lamp out"],
  ["rear_lights", "high level stop lamp out"],
  ["windscreen", "windscreen chipped"],
  ["rear_glass", "wiper blade defective"],
  ["mirrors", "door mirror cracked"],
  ["mirrors", "rear view mirror insecure"],
  ["engine_bay", "oil leak"],
  ["chassis_underbody", "sill corroded"],
  ["exhaust_emissions", "exhaust leaking"],
];

const keys = Object.keys(PICTURE_POINTS);
const pictures = new Map<string, Picture>();
beforeAll(async () => {
  for (const key of keys) pictures.set(key, await read(fileOf(key)));
});

describe.each(keys)("the picture of the %s", (key) => {
  const car: PicturePoints = PICTURE_POINTS[key]!;

  it("has every marker on the car, for each part, side and end", () => {
    const { at } = pictures.get(key)!;
    const misses = FAULTS.flatMap(([zone, words]) =>
      SIDES.flatMap((side) =>
        ENDS.flatMap((end) => {
          const text = [side, end, words].filter(Boolean).join(" ");
          const spot = partSpotFor(car, zone, text);
          return spot && at(spot.x, spot.y)[3]! < 200
            ? [`${zone}: ${text} at ${spot.x}, ${spot.y}`]
            : [];
        }),
      ),
    );
    expect(misses).toEqual([]);
  });

  it("has the wheel markers in the middle of the wheels, and the tyre markers on rubber", () => {
    const picture = pictures.get(key)!;
    for (const wheel of ["frontWheel", "rearWheel"] as const) {
      expect(isOnWheel(picture, car[wheel]), `${wheel} on the wheel`).toBe(true);
      const [x, y] = middleOfWheel(picture, car[wheel]);
      expect(Math.abs(x - car[wheel][0]), `${wheel} across, middle ${x}`).toBeLessThanOrEqual(1.5);
      expect(Math.abs(y - car[wheel][1]), `${wheel} down, middle ${y}`).toBeLessThanOrEqual(2);
    }
    for (const tyre of ["frontTyre", "rearTyre"] as const)
      expect(share(picture, car[tyre], isRubber, 0.5), tyre).toBeGreaterThan(0.8);
  });

  it("has the lamp markers on lamps, not on the paint", () => {
    const picture = pictures.get(key)!;
    for (const lamp of ["headlamp", "farHeadlamp", "fogLamp", "farFogLamp"] as const)
      expect(share(picture, car[lamp], isPaint, 0.5), lamp).toBeLessThan(0.25);
    // Some of the general cars have dark rear lamps with a red edge.
    expect(share(picture, car.tailLamp, isPaint, 0.25), "tailLamp").toBeLessThan(0.25);
    expect(share(picture, car.tailLamp, isRed), "red of the tailLamp").toBeGreaterThan(0.03);
  });

  it("has the sill marker on the lowest part of the side, between the wheels", () => {
    const { at } = pictures.get(key)!;
    const [x, y] = car.sill;
    expect(at(x, y)[3]).toBeGreaterThan(200);
    let below = 0;
    while (at(x, y + below)[3]! > 128) below += 0.25;
    expect(below).toBeLessThanOrEqual(5);
  });

  it("has the exhaust marker at the back, by the rear wheel", () => {
    for (const side of ["Nearside", "Offside", ""]) {
      const spot = partSpotFor(car, "exhaust_emissions", `${side} rear exhaust leaking`.trim())!;
      expect(spot.hidden).toBe(true);
      expect(Math.abs(spot.x - car.rearWheel[0]), side).toBeLessThanOrEqual(
        side === "Offside" ? 14 : 6,
      );
      expect(spot.x, side).toBeGreaterThan(car.sill[0]);
      expect(spot.y, side).toBeGreaterThan(car.rearWheel[1] - 9);
    }
  });

  it("shows the whole car, with no side cut flat", () => {
    const { width, height, pixels } = pictures.get(key)!;
    const solid = (x: number, y: number) => pixels[(y * width + x) * 4 + 3]! > 128;
    const row = (y: number) =>
      Array.from({ length: width }, (_, x) => solid(x, y)).filter(Boolean).length;
    const column = (x: number) =>
      Array.from({ length: height }, (_, y) => solid(x, y)).filter(Boolean).length;
    expect([row(0), row(height - 1), column(0), column(width - 1)]).toEqual([0, 0, 0, 0]);
    // A round tyre ends in a short line. The Peugeot 3008 once ended in 64 pixels, and no other car in over 33.
    const lowest = Array.from({ length: height }, (_, y) => row(y)).findLast((count) => count > 0)!;
    expect(lowest / width).toBeLessThan(0.045);
  });

  it("has a front wheel with no colour in it, and no floor under the doors", () => {
    const picture = pictures.get(key)!;
    const [x, y] = car.frontWheel;
    // The old Fiesta had a blue brake here, with a difference of 48.
    for (let dx = -3; dx <= 3; dx += 0.5)
      for (let dy = -6; dy <= 6; dy += 0.5)
        expect(spread(picture.at(x + dx, y + dy))).toBeLessThan(33);
    for (let px = 60; px <= 75; px += 1)
      for (let py = 88; py < 100; py += 1)
        // An export can leave one step of alpha, which nobody can see.
        expect(picture.at(px, py)[3], `floor at ${px}, ${py}`).toBeLessThanOrEqual(1);
  });
});

describe("the check of a wheel marker", () => {
  it("refuses a marker on the paint over the wheel", () => {
    expect(isOnWheel(pictures.get("audi-a3")!, [87.5, 53])).toBe(false);
  });
});

describe("the paint on the pictures of the pages", () => {
  // Their page screenshots allow 1 per cent of difference, and the whole car is less than that.
  it.each(["example-car", "pricing-hero", "privacy-hero"])(
    "is light blue on %s, with none of the old sage green",
    async (name) => {
      const { pixels } = await read(name);
      let car = 0;
      let blue = 0;
      let sage = 0;
      for (let start = 0; start < pixels.length; start += 4) {
        const [r, g, b, a] = pixels.subarray(start, start + 4) as unknown as number[];
        if (a! < 200) continue;
        car += 1;
        // The books are a much darker blue.
        if (b! - r! > 45 && g! > 95) blue += 1;
        if (g! > r! + 6 && g! > b! + 3) sage += 1;
      }
      expect(blue / car, "light blue").toBeGreaterThan(0.1);
      expect(sage / car, "sage green").toBeLessThan(0.01);
    },
  );
});
