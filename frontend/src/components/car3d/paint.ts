import type { VehicleArchetype } from "@/lib/vehicles/vehicleAssets";

/** Paint shades for the colour names DVLA records. They are close matches, not factory paint. */
const PAINT: Record<string, string> = {
  BEIGE: "#c9b99a",
  BLACK: "#15171a",
  BLUE: "#1f4e8c",
  BRONZE: "#7d5a3a",
  BROWN: "#54382a",
  CREAM: "#ece3cb",
  GOLD: "#b2934f",
  GREEN: "#245c41",
  GREY: "#6a7077",
  MAROON: "#5c1722",
  ORANGE: "#d5621d",
  PINK: "#d98ba6",
  PURPLE: "#4f3470",
  RED: "#ad1a22",
  SILVER: "#b9bfc4",
  TURQUOISE: "#2a8f96",
  WHITE: "#f1f3f4",
  YELLOW: "#e3b81c",
};

export const PAINT_NAMES = Object.keys(PAINT);

/** Returns null when DVLA has no colour we know, so the page can say so instead of guessing. */
export function paintFor(
  dvlaColour: string | null | undefined,
  archetype?: VehicleArchetype,
): string | null {
  const colour = (dvlaColour ?? "").trim().toUpperCase();
  if (archetype === "SUV" && colour === "BLUE") return "#679bc0";
  return PAINT[colour] ?? null;
}
