import { describe, expect, it } from "vitest";
import { resolveVehicleVisual } from "./vehicleAssets";

describe("resolveVehicleVisual", () => {
  it("resolves exact UK model 3D renders when make, model, and body archetype match", () => {
    const countryman = resolveVehicleVisual("MINI", "COOPER S COUNTRYMAN ALL4", "suv");
    expect(countryman.isExactModel).toBe(true);
    expect(countryman.modelKey).toBe("mini-countryman");
    expect(countryman.archetype).toBe("SUV");

    const chr = resolveVehicleVisual("TOYOTA", "C-HR", "suv");
    expect(chr.isExactModel).toBe(true);
    expect(chr.modelKey).toBe("toyota-c-hr");

    const peugeot = resolveVehicleVisual("PEUGEOT", "3008 GT MHEV AUTO", "suv");
    expect(peugeot.isExactModel).toBe(true);
    expect(peugeot.modelKey).toBe("peugeot-3008");

    const focus = resolveVehicleVisual("FORD", "FOCUS", "hatchback");
    expect(focus.isExactModel).toBe(true);
    expect(focus.modelKey).toBe("ford-focus");
  });

  it("falls back to the matching body archetype when body style overrides the base model", () => {
    const focusEstate = resolveVehicleVisual("FORD", "FOCUS ESTATE", "estate");
    expect(focusEstate.isExactModel).toBe(false);
    expect(focusEstate.modelKey).toBeNull();
    expect(focusEstate.archetype).toBe("Estate");

    const yarisCross = resolveVehicleVisual("TOYOTA", "YARIS CROSS", "suv");
    expect(yarisCross.isExactModel).toBe(false);
    expect(yarisCross.modelKey).toBeNull();
    expect(yarisCross.archetype).toBe("SUV");
  });

  it("falls back to generic archetype cutouts for uncovered UK models", () => {
    const qashqai = resolveVehicleVisual("NISSAN", "QASHQAI", "suv");
    expect(qashqai.isExactModel).toBe(false);
    expect(qashqai.modelKey).toBeNull();
    expect(qashqai.archetype).toBe("SUV");
  });
});
