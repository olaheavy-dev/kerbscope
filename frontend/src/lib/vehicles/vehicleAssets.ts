import type { StaticImageData } from "next/image";
import heroCarCutout from "@/assets/hero-car-cutout.webp";
import coupeCutout from "@/assets/vehicles/coupe.webp";
import estateCutout from "@/assets/vehicles/estate.webp";
import audiA3Cutout from "@/assets/vehicles/models/audi-a3.webp";
import fordFocusCutout from "@/assets/vehicles/models/ford-focus.webp";
import hondaCrvCutout from "@/assets/vehicles/models/honda-cr-v.webp";
import miniCountrymanCutout from "@/assets/vehicles/models/mini-countryman.webp";
import peugeot3008Cutout from "@/assets/vehicles/models/peugeot-3008.webp";
import toyotaChrCutout from "@/assets/vehicles/models/toyota-c-hr.webp";
import toyotaYarisCutout from "@/assets/vehicles/models/toyota-yaris.webp";
import vauxhallCorsaCutout from "@/assets/vehicles/models/vauxhall-corsa.webp";
import saloonCutout from "@/assets/vehicles/saloon.webp";
import suvCutout from "@/assets/vehicles/suv.webp";
import vanCutout from "@/assets/vehicles/van.webp";

export const VEHICLE_ARCHETYPES = ["Hatchback", "Saloon", "SUV", "Estate", "Coupe", "Van"] as const;

export type VehicleArchetype = (typeof VEHICLE_ARCHETYPES)[number];

export const VEHICLE_ARCHETYPE_IMAGES: Record<VehicleArchetype, StaticImageData> = {
  Hatchback: heroCarCutout,
  Saloon: saloonCutout,
  SUV: suvCutout,
  Estate: estateCutout,
  Coupe: coupeCutout,
  Van: vanCutout,
};

export interface VehicleModelAsset {
  key: string;
  label: string;
  makes: readonly string[];
  modelTokens: readonly string[];
  archetype: VehicleArchetype;
  image: StaticImageData;
}

export const VEHICLE_MODEL_LIBRARY: readonly VehicleModelAsset[] = [
  {
    key: "mini-countryman",
    label: "MINI Countryman",
    makes: ["mini"],
    modelTokens: ["countryman"],
    archetype: "SUV",
    image: miniCountrymanCutout,
  },
  {
    key: "toyota-c-hr",
    label: "Toyota C-HR",
    makes: ["toyota"],
    modelTokens: ["c-hr", "chr"],
    archetype: "SUV",
    image: toyotaChrCutout,
  },
  {
    key: "ford-focus",
    label: "Ford Focus",
    makes: ["ford"],
    modelTokens: ["focus"],
    archetype: "Hatchback",
    image: fordFocusCutout,
  },
  {
    key: "audi-a3",
    label: "Audi A3",
    makes: ["audi"],
    modelTokens: ["a3"],
    archetype: "Hatchback",
    image: audiA3Cutout,
  },
  {
    key: "peugeot-3008",
    label: "Peugeot 3008",
    makes: ["peugeot"],
    modelTokens: ["3008"],
    archetype: "SUV",
    image: peugeot3008Cutout,
  },
  {
    key: "honda-cr-v",
    label: "Honda CR-V",
    makes: ["honda"],
    modelTokens: ["cr-v", "crv"],
    archetype: "SUV",
    image: hondaCrvCutout,
  },
  {
    key: "toyota-yaris",
    label: "Toyota Yaris",
    makes: ["toyota"],
    modelTokens: ["yaris"],
    archetype: "Hatchback",
    image: toyotaYarisCutout,
  },
  {
    key: "vauxhall-corsa",
    label: "Vauxhall Corsa",
    makes: ["vauxhall", "opel"],
    modelTokens: ["corsa"],
    archetype: "Hatchback",
    image: vauxhallCorsaCutout,
  },
];

export interface ResolvedVehicleVisual {
  image: StaticImageData;
  archetype: VehicleArchetype;
  modelKey: string | null;
  label: string;
  isExactModel: boolean;
  isLegacyTransparentCutout: boolean;
}

export const STUDIO_RENDER_IMAGE_CLASS =
  "h-auto w-full rounded-xl object-contain drop-shadow-2xl [mask-image:radial-gradient(ellipse_92%_88%_at_50%_52%,black_74%,transparent_100%)]";

export const LEGACY_CUTOUT_IMAGE_CLASS = "h-auto w-full object-contain drop-shadow-2xl";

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
      return entry.modelTokens.some((token) => containsWord(normalizedModel, token));
    });

    if (match) {
      return {
        image: match.image,
        archetype: match.archetype,
        modelKey: match.key,
        label: match.label,
        isExactModel: true,
        isLegacyTransparentCutout: false,
      };
    }
  }

  return {
    image: VEHICLE_ARCHETYPE_IMAGES[archetype],
    archetype,
    modelKey: null,
    label: archetype,
    isExactModel: false,
    isLegacyTransparentCutout: archetype === "Hatchback",
  };
}
