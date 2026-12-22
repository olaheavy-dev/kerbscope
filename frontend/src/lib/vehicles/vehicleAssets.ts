import type { StaticImageData } from "next/image";
import heroCarCutout from "@/assets/hero-car-cutout.webp";
import coupeCutout from "@/assets/vehicles/coupe.webp";
import estateCutout from "@/assets/vehicles/estate.webp";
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

export function resolveVehicleArchetype(raw: string): VehicleArchetype {
  const lower = raw.trim().toLowerCase();
  if (lower.includes("saloon") || lower.includes("sedan")) return "Saloon";
  if (lower.includes("suv") || lower.includes("4x4") || lower.includes("crossover")) return "SUV";
  if (lower.includes("estate") || lower.includes("tourer")) return "Estate";
  if (lower.includes("coupe")) return "Coupe";
  if (lower.includes("van") || lower.includes("panel")) return "Van";
  return "Hatchback";
}
