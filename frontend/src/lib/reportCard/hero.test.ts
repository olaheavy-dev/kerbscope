import { describe, expect, it } from "vitest";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { balanced, wrap } from "./draw";
import { CAR, NAME_RIGHT } from "./hero";

describe("the name of the car on the report card", () => {
  it.each(Object.entries(PICTURE_POINTS))("ends before the far mirror of the %s", (_, points) => {
    // The point is the middle of the mirror, which is up to 5 per cent of the picture wide.
    const mirror = 100 - CAR.right - CAR.width + (CAR.width * (points.farMirror[0] - 2.5)) / 100;
    expect(NAME_RIGHT).toBeLessThan(mirror);
  });
});

describe("a balanced name", () => {
  const measure = (text: string) => text.length * 10;
  const names = [
    "2021 Volkswagen Polo",
    "2021 Mini Countryman",
    "2021 Kia Sportage",
    "2021 Mercedes-Benz A 180",
  ];
  const widths = Array.from({ length: 24 }, (_, step) => 130 + step * 10);
  it.each(names)("never cuts a word that fits: %s", (name) => {
    for (const width of widths) {
      const lines = wrap(name, balanced(name, width, measure), measure);
      expect(lines.join(" "), `${width} wide`).toBe(name);
      expect(lines, `${width} wide`).toHaveLength(wrap(name, width, measure).length);
    }
  });
});
