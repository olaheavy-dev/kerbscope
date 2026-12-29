import type { StaticImageData } from "next/image";
import audiA3Cutout from "@/assets/vehicles/neutral/audi-a3.webp";
import bmw3SeriesCutout from "@/assets/vehicles/neutral/bmw-3-series.webp";
import coupeCutout from "@/assets/vehicles/neutral/coupe.webp";
import estateCutout from "@/assets/vehicles/neutral/estate.webp";
import fordFiestaCutout from "@/assets/vehicles/neutral/ford-fiesta.webp";
import fordFocusCutout from "@/assets/vehicles/neutral/ford-focus.webp";
import hatchbackCutout from "@/assets/vehicles/neutral/hatchback.webp";
import hondaCrvCutout from "@/assets/vehicles/neutral/honda-cr-v.webp";
import miniCooperCutout from "@/assets/vehicles/neutral/mini-cooper.webp";
import miniCountrymanCutout from "@/assets/vehicles/neutral/mini-countryman.webp";
import nissanQashqaiCutout from "@/assets/vehicles/neutral/nissan-qashqai.webp";
import peugeot3008Cutout from "@/assets/vehicles/neutral/peugeot-3008.webp";
import saloonCutout from "@/assets/vehicles/neutral/saloon.webp";
import suvCutout from "@/assets/vehicles/neutral/suv.webp";
import toyotaChrCutout from "@/assets/vehicles/neutral/toyota-c-hr.webp";
import toyotaYarisCutout from "@/assets/vehicles/neutral/toyota-yaris.webp";
import vanCutout from "@/assets/vehicles/neutral/van.webp";
import vauxhallAstraCutout from "@/assets/vehicles/neutral/vauxhall-astra.webp";
import vauxhallCorsaCutout from "@/assets/vehicles/neutral/vauxhall-corsa.webp";
import volkswagenGolfCutout from "@/assets/vehicles/neutral/volkswagen-golf.webp";
import volkswagenPoloCutout from "@/assets/vehicles/neutral/volkswagen-polo.webp";
import audiA3Paint from "@/assets/vehicles/paint/audi-a3.webp";
import bmw3SeriesPaint from "@/assets/vehicles/paint/bmw-3-series.webp";
import coupePaint from "@/assets/vehicles/paint/coupe.webp";
import estatePaint from "@/assets/vehicles/paint/estate.webp";
import fordFiestaPaint from "@/assets/vehicles/paint/ford-fiesta.webp";
import fordFocusPaint from "@/assets/vehicles/paint/ford-focus.webp";
import hatchbackPaint from "@/assets/vehicles/paint/hatchback.webp";
import hondaCrvPaint from "@/assets/vehicles/paint/honda-cr-v.webp";
import miniCooperPaint from "@/assets/vehicles/paint/mini-cooper.webp";
import miniCountrymanPaint from "@/assets/vehicles/paint/mini-countryman.webp";
import nissanQashqaiPaint from "@/assets/vehicles/paint/nissan-qashqai.webp";
import peugeot3008Paint from "@/assets/vehicles/paint/peugeot-3008.webp";
import saloonPaint from "@/assets/vehicles/paint/saloon.webp";
import suvPaint from "@/assets/vehicles/paint/suv.webp";
import toyotaChrPaint from "@/assets/vehicles/paint/toyota-c-hr.webp";
import toyotaYarisPaint from "@/assets/vehicles/paint/toyota-yaris.webp";
import vanPaint from "@/assets/vehicles/paint/van.webp";
import vauxhallAstraPaint from "@/assets/vehicles/paint/vauxhall-astra.webp";
import vauxhallCorsaPaint from "@/assets/vehicles/paint/vauxhall-corsa.webp";
import volkswagenGolfPaint from "@/assets/vehicles/paint/volkswagen-golf.webp";
import volkswagenPoloPaint from "@/assets/vehicles/paint/volkswagen-polo.webp";

export const VEHICLE_ARCHETYPES = ["Hatchback", "Saloon", "SUV", "Estate", "Coupe", "Van"] as const;

export type VehicleArchetype = (typeof VEHICLE_ARCHETYPES)[number];

/** A picture of a car in grey, and where its paint is. PaintedCar puts the colour on (#383). */
export interface CarPicture {
  image: StaticImageData;
  paintArea: StaticImageData;
}

export const VEHICLE_ARCHETYPE_PICTURES: Record<VehicleArchetype, CarPicture> = {
  Hatchback: { image: hatchbackCutout, paintArea: hatchbackPaint },
  Saloon: { image: saloonCutout, paintArea: saloonPaint },
  SUV: { image: suvCutout, paintArea: suvPaint },
  Estate: { image: estateCutout, paintArea: estatePaint },
  Coupe: { image: coupeCutout, paintArea: coupePaint },
  Van: { image: vanCutout, paintArea: vanPaint },
};

export interface VehicleModelAsset extends CarPicture {
  key: string;
  label: string;
  makes: readonly string[];
  modelTokens: readonly string[];
  excludeModelTokens?: readonly string[];
  archetype: VehicleArchetype;
}

export const VEHICLE_MODEL_LIBRARY: readonly VehicleModelAsset[] = [
  {
    key: "mini-countryman",
    label: "MINI Countryman",
    makes: ["mini"],
    modelTokens: ["countryman"],
    archetype: "SUV",
    image: miniCountrymanCutout,
    paintArea: miniCountrymanPaint,
  },
  {
    key: "toyota-c-hr",
    label: "Toyota C-HR",
    makes: ["toyota"],
    modelTokens: ["c-hr", "chr"],
    archetype: "SUV",
    image: toyotaChrCutout,
    paintArea: toyotaChrPaint,
  },
  {
    key: "ford-fiesta",
    label: "Ford Fiesta",
    makes: ["ford"],
    modelTokens: ["fiesta"],
    excludeModelTokens: ["van"],
    archetype: "Hatchback",
    image: fordFiestaCutout,
    paintArea: fordFiestaPaint,
  },
  {
    key: "volkswagen-golf",
    label: "Volkswagen Golf",
    makes: ["volkswagen", "vw"],
    modelTokens: ["golf"],
    excludeModelTokens: ["estate", "variant", "cabriolet", "convertible", "sv", "plus", "alltrack"],
    archetype: "Hatchback",
    image: volkswagenGolfCutout,
    paintArea: volkswagenGolfPaint,
  },
  {
    key: "bmw-3-series",
    label: "BMW 3 Series",
    makes: ["bmw"],
    modelTokens: [
      "3 series",
      "316d",
      "316i",
      "318d",
      "318i",
      "320d",
      "320i",
      "325d",
      "325i",
      "328i",
      "330d",
      "330e",
      "330i",
      "335d",
      "335i",
      "340i",
      "m340d",
      "m340i",
    ],
    excludeModelTokens: [
      "touring",
      "estate",
      "coupe",
      "convertible",
      "cabriolet",
      "gt",
      "gran turismo",
      "compact",
    ],
    archetype: "Saloon",
    image: bmw3SeriesCutout,
    paintArea: bmw3SeriesPaint,
  },
  {
    key: "mini-cooper",
    label: "MINI Cooper",
    makes: ["mini"],
    modelTokens: ["cooper", "one", "hatch", "mini"],
    excludeModelTokens: [
      "countryman",
      "clubman",
      "paceman",
      "convertible",
      "cabriolet",
      "coupe",
      "roadster",
    ],
    archetype: "Hatchback",
    image: miniCooperCutout,
    paintArea: miniCooperPaint,
  },
  {
    key: "volkswagen-polo",
    label: "Volkswagen Polo",
    makes: ["volkswagen", "vw"],
    modelTokens: ["polo"],
    excludeModelTokens: ["saloon", "sedan", "estate", "van"],
    archetype: "Hatchback",
    image: volkswagenPoloCutout,
    paintArea: volkswagenPoloPaint,
  },
  {
    key: "vauxhall-astra",
    label: "Vauxhall Astra",
    makes: ["vauxhall", "opel"],
    modelTokens: ["astra"],
    excludeModelTokens: [
      "estate",
      "tourer",
      "convertible",
      "twintop",
      "coupe",
      "gtc",
      "van",
      "astravan",
    ],
    archetype: "Hatchback",
    image: vauxhallAstraCutout,
    paintArea: vauxhallAstraPaint,
  },
  {
    key: "nissan-qashqai",
    label: "Nissan Qashqai",
    makes: ["nissan"],
    modelTokens: ["qashqai"],
    archetype: "SUV",
    image: nissanQashqaiCutout,
    paintArea: nissanQashqaiPaint,
  },
  {
    key: "ford-focus",
    label: "Ford Focus",
    makes: ["ford"],
    modelTokens: ["focus"],
    archetype: "Hatchback",
    image: fordFocusCutout,
    paintArea: fordFocusPaint,
  },
  {
    key: "audi-a3",
    label: "Audi A3",
    makes: ["audi"],
    modelTokens: ["a3"],
    archetype: "Hatchback",
    image: audiA3Cutout,
    paintArea: audiA3Paint,
  },
  {
    key: "peugeot-3008",
    label: "Peugeot 3008",
    makes: ["peugeot"],
    modelTokens: ["3008"],
    archetype: "SUV",
    image: peugeot3008Cutout,
    paintArea: peugeot3008Paint,
  },
  {
    key: "honda-cr-v",
    label: "Honda CR-V",
    makes: ["honda"],
    modelTokens: ["cr-v", "crv"],
    archetype: "SUV",
    image: hondaCrvCutout,
    paintArea: hondaCrvPaint,
  },
  {
    key: "toyota-yaris",
    label: "Toyota Yaris",
    makes: ["toyota"],
    modelTokens: ["yaris"],
    archetype: "Hatchback",
    image: toyotaYarisCutout,
    paintArea: toyotaYarisPaint,
  },
  {
    key: "vauxhall-corsa",
    label: "Vauxhall Corsa",
    makes: ["vauxhall", "opel"],
    modelTokens: ["corsa"],
    archetype: "Hatchback",
    image: vauxhallCorsaCutout,
    paintArea: vauxhallCorsaPaint,
  },
];

export interface ResolvedVehicleVisual extends CarPicture {
  archetype: VehicleArchetype;
  modelKey: string | null;
  label: string;
  isExactModel: boolean;
}

export const VEHICLE_CUTOUT_IMAGE_CLASS = "h-auto w-full object-contain drop-shadow-2xl";

export function resolveVehicleArchetype(raw: string): VehicleArchetype {
  const lower = raw.trim().toLowerCase();
  if (lower.includes("saloon") || lower.includes("sedan")) return "Saloon";
  if (lower.includes("suv") || lower.includes("4x4") || lower.includes("crossover")) return "SUV";
  if (lower.includes("estate") || lower.includes("tourer")) return "Estate";
  if (lower.includes("coupe")) return "Coupe";
  if (lower.includes("van") || lower.includes("panel")) return "Van";
  return "Hatchback";
}

function containsWord(text: string, token: string): boolean {
  let index = text.indexOf(token);
  while (index >= 0) {
    const beforeChar = index > 0 ? text[index - 1] : "";
    const afterChar = index + token.length < text.length ? text[index + token.length] : "";
    const beforeOk = !beforeChar || !/[a-z0-9]/i.test(beforeChar);
    const afterOk = !afterChar || !/[a-z0-9]/i.test(afterChar);
    if (beforeOk && afterOk) {
      return true;
    }
    index = text.indexOf(token, index + 1);
  }
  return false;
}

export function resolveVehicleVisual(
  make: string,
  model: string,
  rawArchetype: string,
): ResolvedVehicleVisual {
  const archetype = resolveVehicleArchetype(rawArchetype);
  const normalizedMake = make.trim().toLowerCase();
  const normalizedModel = model.trim().toLowerCase();

  if (normalizedModel && normalizedModel !== "unknown") {
    const match = VEHICLE_MODEL_LIBRARY.find((entry) => {
      if (entry.archetype !== archetype) return false;
      const makeMatches =
        !normalizedMake || entry.makes.some((m) => containsWord(normalizedMake, m));
      if (!makeMatches) return false;
      if (entry.excludeModelTokens?.some((token) => containsWord(normalizedModel, token))) {
        return false;
      }
      return entry.modelTokens.some((token) => containsWord(normalizedModel, token));
    });

    if (match) {
      return {
        image: match.image,
        paintArea: match.paintArea,
        archetype: match.archetype,
        modelKey: match.key,
        label: match.label,
        isExactModel: true,
      };
    }
  }

  return {
    ...VEHICLE_ARCHETYPE_PICTURES[archetype],
    archetype,
    modelKey: null,
    label: archetype,
    isExactModel: false,
  };
}
