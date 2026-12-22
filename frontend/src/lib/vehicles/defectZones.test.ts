import { describe, expect, it } from "vitest";
import { computeDefectPinCoordinates } from "./defectZones";

describe("computeDefectPinCoordinates", () => {
  it("places front tyres on the front-left wheel and rear tyres on the rear-left wheel", () => {
    const [frontTyre, rearTyre] = computeDefectPinCoordinates(["front_left_tyre", "rear_tyres"]);
    expect(Number.parseFloat(frontTyre!.left)).toBeLessThan(55);
    expect(Number.parseFloat(rearTyre!.left)).toBeGreaterThan(80);
  });

  it("places headlamps on the nose, windscreen on the upper glass, and exhaust at the rear", () => {
    const [lights, screen, exhaust] = computeDefectPinCoordinates([
      "front_lights",
      "windscreen",
      "exhaust_emissions",
    ]);
    expect(Number.parseFloat(lights!.left)).toBeLessThan(32);
    expect(Number.parseFloat(screen!.top)).toBeLessThan(32);
    expect(Number.parseFloat(exhaust!.left)).toBeGreaterThan(85);
  });

  it("fans out multiple pins in the same zone so none overlap", () => {
    const coords = computeDefectPinCoordinates(["front_tyres", "front_tyres", "front_tyres"]);
    const unique = new Set(coords.map((c) => `${c.left},${c.top}`));
    expect(unique.size).toBe(3);
  });
});
