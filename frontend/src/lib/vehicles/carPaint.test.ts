// @vitest-environment node
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { coatFor, NEUTRAL_PAINT, PAINT_NAMES } from "@/components/car3d/paint";
import { PICTURE_POINTS, type Point } from "./picturePoints";

// Paints the real pictures as the page does, and reads the pixels (#383).

// Next.js brings sharp, and nothing else here needs it.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp");

const FOLDER = join(process.cwd(), "src/assets/vehicles");
const keys = Object.keys(PICTURE_POINTS);

type Pixels = { width: number; height: number; data: Uint8Array };
const read = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};
/** The light blue picture that the other two come from. */
const originalOf = (key: string) =>
  key === "Hatchback"
    ? join(FOLDER, "../hero-car-cutout.webp")
    : join(FOLDER, /^[A-Z]/.test(key) ? `${key.toLowerCase()}.webp` : `models/${key}.webp`);

const cars = new Map<string, { original: Pixels; neutral: Pixels; area: Pixels }>();
beforeAll(async () => {
  for (const key of keys)
    cars.set(key, {
      original: await read(originalOf(key)),
      neutral: await read(join(FOLDER, "neutral", `${key.toLowerCase()}.webp`)),
      area: await read(join(FOLDER, "paint", `${key.toLowerCase()}.webp`)),
    });
});

const colourAt = ({ data }: Pixels, pixel: number) => [...data.subarray(pixel * 4, pixel * 4 + 4)];
const channels = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);

/** The formula of "overlay": https://www.w3.org/TR/compositing-1/#blendingoverlay */
const overlay = (under: number, over: number) =>
  under <= 0.5 ? 2 * under * over : 1 - 2 * (1 - under) * (1 - over);

/** The mean colour of the bodywork, from 0 to 1. */
function meanPaint({ neutral, area }: { neutral: Pixels; area: Pixels }, colour: string) {
  const { shade, blend, strength } = coatFor(colour);
  const over = channels(shade);
  const sum = [0, 0, 0];
  let count = 0;
  for (let pixel = 0; pixel < area.width * area.height; pixel += 7) {
    if (area.data[pixel * 4 + 3]! < 250) continue;
    count += 1;
    for (const part of [0, 1, 2]) {
      const under = neutral.data[pixel * 4 + part]! / 255;
      const coat = blend === "overlay" ? overlay(under, over[part]!) : over[part]!;
      sum[part]! += under * (1 - strength) + coat * strength;
    }
  }
  return sum.map((value) => value / count);
}

/** The mean paint in a small box round a place, from 0 to 1. */
function paintAt({ width, height, data }: Pixels, [x, y]: Point, size: number) {
  let sum = 0;
  let count = 0;
  for (let dx = -size; dx <= size; dx += 0.25)
    for (let dy = -size; dy <= size; dy += 0.25) {
      const column = Math.floor(((x + dx) / 100) * width);
      const row = Math.floor(((y + dy) / 100) * height);
      sum += data[(row * width + column) * 4 + 3]! / 255;
      count += 1;
    }
  return sum / count;
}

it("has a grey picture and a paint area for every car, and no others", () => {
  const files = keys.map((key) => `${key.toLowerCase()}.webp`).sort();
  expect(keys).toHaveLength(21);
  for (const folder of ["neutral", "paint"]) {
    expect(existsSync(join(FOLDER, folder))).toBe(true);
    expect(readdirSync(join(FOLDER, folder)).sort()).toEqual(files);
  }
});

describe.each(keys)("the paint of the %s", (key) => {
  it("covers a good part of the car, and nothing outside it", () => {
    const { neutral, area } = cars.get(key)!;
    expect([area.width, area.height]).toEqual([neutral.width, neutral.height]);
    let car = 0;
    let paint = 0;
    let outside = 0;
    for (let pixel = 0; pixel < area.width * area.height; pixel++) {
      const isCar = neutral.data[pixel * 4 + 3]! > 0;
      const isPaint = area.data[pixel * 4 + 3]! > 25;
      if (isCar) car += 1;
      if (isCar && isPaint) paint += 1;
      if (!isCar && isPaint) outside += 1;
    }
    expect(paint / car).toBeGreaterThan(0.35);
    expect(paint / car).toBeLessThan(0.75);
    // An edge can differ by a pixel after the files are made small.
    expect(outside / car).toBeLessThan(0.001);
  });

  it("is never on the glass, a wheel, a tyre, a lamp or the number plate", () => {
    const { original, neutral, area } = cars.get(key)!;
    const car = PICTURE_POINTS[key]!;
    for (const part of ["windscreen", "frontWheel", "rearWheel"] as const)
      expect(paintAt(area, car[part], 1.5), part).toBeLessThan(0.01);
    for (const part of ["frontTyre", "rearTyre"] as const)
      expect(paintAt(area, car[part], 0.5), part).toBeLessThan(0.01);
    for (const part of ["headlamp", "farHeadlamp", "fogLamp", "tailLamp"] as const)
      expect(paintAt(area, car[part], 0.25), part).toBeLessThan(0.25);
    // Only a narrow strip of this one shows, at the edge of the picture.
    expect(paintAt(area, car.farFogLamp, 0.25), "farFogLamp").toBeLessThan(0.5);

    // Nothing that is very dark, such as a tyre, a grille or black trim, is a large part of the paint.
    let dark = 0;
    let paint = 0;
    for (let pixel = 0; pixel < area.width * area.height; pixel++) {
      if (area.data[pixel * 4 + 3]! < 250) continue;
      paint += 1;
      if (colourAt(neutral, pixel)[0]! < 40) dark += 1;
    }
    expect(dark / paint, "dark parts").toBeLessThan(0.015);

    // The plate is the largest plain white area low on the front. The rest of that area is sheen.
    let plate = 0;
    let painted = 0;
    for (let y = 0.6; y < 0.92; y += 1 / 540)
      for (let x = 0.05; x < 0.24; x += 1 / 960) {
        const pixel = Math.floor(y * area.height) * area.width + Math.floor(x * area.width);
        const [r, g, b, a] = colourAt(original, pixel) as [number, number, number, number];
        if (a < 250 || Math.min(r, g, b) < 195 || Math.abs(b - r) > 12) continue;
        plate += 1;
        if (area.data[pixel * 4 + 3]! > 128) painted += 1;
      }
    expect(plate, "size of the plate").toBeGreaterThan(800);
    expect(painted / plate, "paint on the plate").toBeLessThan(0.1);
  });

  it("has no blue left in the grey picture", () => {
    const { neutral } = cars.get(key)!;
    let car = 0;
    let blue = 0;
    for (let pixel = 0; pixel < neutral.width * neutral.height; pixel++) {
      const [r, , b, a] = colourAt(neutral, pixel) as [number, number, number, number];
      if (a < 200) continue;
      car += 1;
      if (b - r > 30) blue += 1;
    }
    expect(blue / car).toBeLessThan(0.001);
  });

  it.each([...PAINT_NAMES, "UNKNOWN"])("comes out close to the shade when it is %s", (colour) => {
    const shade = channels(coatFor(colour).shade);
    const mean = meanPaint(cars.get(key)!, colour);
    for (const part of [0, 1, 2]) expect(Math.abs(mean[part]! - shade[part]!)).toBeLessThan(0.12);
  });

  it("keeps light and shadow, and is flatter when we do not know the colour", () => {
    const { neutral, area } = cars.get(key)!;
    const tones: number[] = [];
    for (let pixel = 0; pixel < area.width * area.height; pixel += 5)
      if (area.data[pixel * 4 + 3]! > 250) tones.push(neutral.data[pixel * 4]! / 255);
    tones.sort((a, b) => a - b);
    const spreadOf = (colour: string) => {
      const { shade, blend, strength } = coatFor(colour);
      const over = channels(shade)[0]!;
      const [dark, light] = [0.05, 0.95].map((share) => {
        const under = tones[Math.floor(tones.length * share)]!;
        return (
          under * (1 - strength) + (blend === "overlay" ? overlay(under, over) : over) * strength
        );
      }) as [number, number];
      return light - dark;
    };
    for (const colour of ["WHITE", "BLACK", "SILVER", "YELLOW"])
      expect(spreadOf(colour), colour).toBeGreaterThan(0.12);
    expect(spreadOf("UNKNOWN")).toBeLessThan(spreadOf("GREY"));
  });
});

it("has no red or magenta in the side windows of the SUV (#471)", () => {
  const { original, neutral } = cars.get("SUV")!;
  for (const [name, picture] of Object.entries({ original, neutral })) {
    let strange = 0;
    // The rear side windows and their corner. The tail lamp is further back.
    for (let y = 60; y < 175; y++)
      for (let x = 580; x < 830; x++) {
        const [r, g] = colourAt(picture, y * picture.width + x) as [number, number];
        if (r - g > 12) strange += 1;
      }
    expect(strange, name).toBe(0);
  }
});

describe("the coat for a colour name", () => {
  it.each(PAINT_NAMES)("is the shade of the 3D car for %s", (colour) => {
    expect(coatFor(colour)).toMatchObject({ isRecorded: true, blend: "overlay", strength: 1 });
  });

  it.each(["UNKNOWN", "MULTI-COLOUR", "", null, undefined, "NOT STATED", "constructor"])(
    "is a flat neutral grey for %s",
    (colour) => {
      expect(coatFor(colour)).toMatchObject({
        isRecorded: false,
        shade: NEUTRAL_PAINT,
        blend: "normal",
      });
    },
  );

  it("gives a thin edge only to paint that is hard to see on a dark or a light page", () => {
    for (const colour of ["BLACK", "MAROON", "BROWN", "PURPLE", "GREEN", "BLUE"])
      expect(coatFor(colour).edge, colour).toBe("light");
    for (const colour of ["WHITE", "CREAM", "SILVER", "BEIGE", "YELLOW"])
      expect(coatFor(colour).edge, colour).toBe("dark");
    for (const colour of ["RED", "GREY", "UNKNOWN"])
      expect(coatFor(colour).edge, colour).toBeNull();
  });
});
