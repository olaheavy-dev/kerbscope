import { describe, expect, it } from "vitest";
import { resolveVehicleVisual, VEHICLE_ARCHETYPES } from "./vehicleAssets";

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

  it("resolves each of the added UK best-selling models including DVLA/DVSA variant names", () => {
    const fiesta = resolveVehicleVisual("FORD", "FIESTA ZETEC", "hatchback");
    expect(fiesta.isExactModel).toBe(true);
    expect(fiesta.modelKey).toBe("ford-fiesta");

    const golf = resolveVehicleVisual("VOLKSWAGEN", "GOLF MATCH", "hatchback");
    expect(golf.isExactModel).toBe(true);
    expect(golf.modelKey).toBe("volkswagen-golf");

    const bmwSeries = resolveVehicleVisual("BMW", "3 SERIES", "saloon");
    expect(bmwSeries.isExactModel).toBe(true);
    expect(bmwSeries.modelKey).toBe("bmw-3-series");

    const bmw320d = resolveVehicleVisual("BMW", "320D M SPORT", "saloon");
    expect(bmw320d.isExactModel).toBe(true);
    expect(bmw320d.modelKey).toBe("bmw-3-series");

    const bmw330e = resolveVehicleVisual("BMW", "330E SE", "saloon");
    expect(bmw330e.isExactModel).toBe(true);
    expect(bmw330e.modelKey).toBe("bmw-3-series");

    const miniCooper = resolveVehicleVisual("MINI", "COOPER S", "hatchback");
    expect(miniCooper.isExactModel).toBe(true);
    expect(miniCooper.modelKey).toBe("mini-cooper");

    const miniOne = resolveVehicleVisual("MINI", "MINI ONE", "hatchback");
    expect(miniOne.isExactModel).toBe(true);
    expect(miniOne.modelKey).toBe("mini-cooper");

    const polo = resolveVehicleVisual("VOLKSWAGEN", "POLO SE", "hatchback");
    expect(polo.isExactModel).toBe(true);
    expect(polo.modelKey).toBe("volkswagen-polo");

    const astra = resolveVehicleVisual("VAUXHALL", "ASTRA SRI", "hatchback");
    expect(astra.isExactModel).toBe(true);
    expect(astra.modelKey).toBe("vauxhall-astra");

    const qashqai = resolveVehicleVisual("NISSAN", "QASHQAI N-CONNECTA", "suv");
    expect(qashqai.isExactModel).toBe(true);
    expect(qashqai.modelKey).toBe("nissan-qashqai");
    expect(qashqai.archetype).toBe("SUV");
  });

  it("falls back to the matching body archetype when body style overrides the base model", () => {
    const focusEstate = resolveVehicleVisual("FORD", "FOCUS ESTATE", "estate");
    expect(focusEstate.isExactModel).toBe(false);
    expect(focusEstate.modelKey).toBeNull();
    expect(focusEstate.archetype).toBe("Estate");

    const astraEstate = resolveVehicleVisual("VAUXHALL", "ASTRA ESTATE", "estate");
    expect(astraEstate.isExactModel).toBe(false);
    expect(astraEstate.modelKey).toBeNull();
    expect(astraEstate.archetype).toBe("Estate");

    const bmwTouring = resolveVehicleVisual("BMW", "320D TOURING", "estate");
    expect(bmwTouring.isExactModel).toBe(false);
    expect(bmwTouring.modelKey).toBeNull();
    expect(bmwTouring.archetype).toBe("Estate");

    const bmwEstate = resolveVehicleVisual("BMW", "3 SERIES ESTATE", "estate");
    expect(bmwEstate.isExactModel).toBe(false);
    expect(bmwEstate.modelKey).toBeNull();
    expect(bmwEstate.archetype).toBe("Estate");

    const golfEstate = resolveVehicleVisual("VOLKSWAGEN", "GOLF ESTATE", "estate");
    expect(golfEstate.isExactModel).toBe(false);
    expect(golfEstate.modelKey).toBeNull();
    expect(golfEstate.archetype).toBe("Estate");

    const yarisCross = resolveVehicleVisual("TOYOTA", "YARIS CROSS", "suv");
    expect(yarisCross.isExactModel).toBe(false);
    expect(yarisCross.modelKey).toBeNull();
    expect(yarisCross.archetype).toBe("SUV");
  });

  it("does not match similar names to the wrong car even if body archetype is unknown", () => {
    const countrymanUnknown = resolveVehicleVisual("MINI", "COOPER COUNTRYMAN", "unknown");
    expect(countrymanUnknown.isExactModel).toBe(false);
    expect(countrymanUnknown.modelKey).toBeNull();

    const clubmanUnknown = resolveVehicleVisual("MINI", "COOPER CLUBMAN", "unknown");
    expect(clubmanUnknown.isExactModel).toBe(false);
    expect(clubmanUnknown.modelKey).toBeNull();

    const golfEstateUnknown = resolveVehicleVisual("VOLKSWAGEN", "GOLF ESTATE", "unknown");
    expect(golfEstateUnknown.isExactModel).toBe(false);
    expect(golfEstateUnknown.modelKey).toBeNull();

    const astraTourerUnknown = resolveVehicleVisual("VAUXHALL", "ASTRA SPORTS TOURER", "unknown");
    expect(astraTourerUnknown.isExactModel).toBe(false);
    expect(astraTourerUnknown.modelKey).toBeNull();

    const fiestaVanUnknown = resolveVehicleVisual("FORD", "FIESTA VAN", "unknown");
    expect(fiestaVanUnknown.isExactModel).toBe(false);
    expect(fiestaVanUnknown.modelKey).toBeNull();
  });

  it("falls back to generic archetype cutouts for uncovered UK models", () => {
    const tucson = resolveVehicleVisual("HYUNDAI", "TUCSON", "suv");
    expect(tucson.isExactModel).toBe(false);
    expect(tucson.modelKey).toBeNull();
    expect(tucson.archetype).toBe("SUV");
  });

  it("gives the beam a hatchback with no floor and no dots, and every other car as it is", () => {
    const usual = resolveVehicleVisual("KIA", "PICANTO", "hatchback");
    expect(String(usual.beamImage)).toContain("vehicles/hatchback.webp");
    expect(usual.beamImage).not.toBe(usual.image);
    for (const body of VEHICLE_ARCHETYPES.filter((one) => one !== "Hatchback")) {
      const { image, beamImage } = resolveVehicleVisual("", "", body);
      expect(beamImage).toBe(image);
    }
    const fiesta = resolveVehicleVisual("FORD", "FIESTA", "hatchback");
    expect(fiesta.beamImage).toBe(fiesta.image);
  });
});
