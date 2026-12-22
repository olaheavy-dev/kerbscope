import { describe, expect, it } from "vitest";
import { computeDefectPinCoordinates, type StageDimensions } from "./defectZones";

function minPairwiseDistancePx(
  coords: ReadonlyArray<{ left: string; top: string }>,
  stage: StageDimensions,
): number {
  const points = coords.map((c) => ({
    x: (Number.parseFloat(c.left) / 100) * stage.width,
    y: (Number.parseFloat(c.top) / 100) * stage.height,
  }));
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const dist = Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y);
      if (dist < min) min = dist;
    }
  }
  return min;
}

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

  it("maintains >= 44px separation between repeated front_tyres pins on narrow 300x169px layouts", () => {
    const narrowStage = { width: 300, height: 169 };
    const coords = computeDefectPinCoordinates(
      ["front_tyres", "front_tyres", "front_tyres"],
      narrowStage,
    );
    expect(minPairwiseDistancePx(coords, narrowStage)).toBeGreaterThanOrEqual(44);
  });

  it("maintains >= 44px separation for six repeated edge-zone defects (exhaust_emissions and rear_lights)", () => {
    const narrowStage = { width: 300, height: 169 };

    const sixExhaust = computeDefectPinCoordinates(
      [
        "exhaust_emissions",
        "exhaust_emissions",
        "exhaust_emissions",
        "exhaust_emissions",
        "exhaust_emissions",
        "exhaust_emissions",
      ],
      narrowStage,
    );
    expect(minPairwiseDistancePx(sixExhaust, narrowStage)).toBeGreaterThanOrEqual(44);

    const sixRearLights = computeDefectPinCoordinates(
      ["rear_lights", "rear_lights", "rear_lights", "rear_lights", "rear_lights", "rear_lights"],
      narrowStage,
    );
    expect(minPairwiseDistancePx(sixRearLights, narrowStage)).toBeGreaterThanOrEqual(44);
  });
});
