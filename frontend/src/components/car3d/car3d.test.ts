import { describe, expect, it } from "vitest";
import { anchorFor } from "./anchors";
import { buildHatchback } from "./hatchbackShape";
import { paintFor } from "./paint";

describe("3D hatchback", () => {
  it("uses the DVLA colour and never guesses an unknown one", () => {
    expect(paintFor("blue ")).toBe(paintFor("BLUE"));
    expect(paintFor("BLUE")).not.toBeNull();
    expect(paintFor("UNKNOWN")).toBeNull();
    expect(paintFor(null)).toBeNull();
  });

  it("puts nearside items on the passenger side and offside items on the driver's side", () => {
    expect(anchorFor("front_left_brake")[2]).toBeLessThan(0);
    expect(anchorFor("front_right_brake")[2]).toBeGreaterThan(0);
    expect(anchorFor("rear_left_tyre")[0]).toBeLessThan(0);
    expect(anchorFor("something new")).toEqual(anchorFor("general"));
  });

  it("builds a car sized shape with no broken points", () => {
    const parts = buildHatchback();
    let longest = 0;
    for (const { geometry } of parts) {
      const values = Array.from(geometry.getAttribute("position").array);
      expect(values.every(Number.isFinite)).toBe(true);
      longest = Math.max(longest, ...values.filter((_, i) => i % 3 === 0).map(Math.abs));
    }
    expect(longest * 2).toBeGreaterThan(3.8);
    expect(longest * 2).toBeLessThan(4.2);
  });

  it("gives the car a white front plate and a yellow rear plate", () => {
    const plate = (material: string) => buildHatchback().filter((p) => p.material === material);
    expect(plate("plate-white").every((p) => p.key.startsWith("front"))).toBe(true);
    expect(plate("plate-yellow").every((p) => p.key.startsWith("rear"))).toBe(true);
  });
});
