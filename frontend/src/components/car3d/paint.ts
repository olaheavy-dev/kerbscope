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
  // The one shape with a paler blue, on the picture and in 3D. It is not a fault of the model (#471): the owner chose it on
  // 26 December 2026, after finding the deeper blue too dark on this body (docs/decisions/README.md).
  if (archetype === "SUV" && colour === "BLUE") return "#679bc0";
  return PAINT[colour] ?? null;
}

/** A flat grey, like primer. It stands for a colour that we do not know, on the picture and on the 3D car. */
export const NEUTRAL_PAINT = "#8d9298";

/**
 * How the colour goes over the grey picture of a car, on the page and on the saved card. The paint of that picture has
 * the middle grey as its middle tone. "overlay" turns the middle grey into the colour itself, and keeps what is lighter
 * or darker as light and shadow. It is the same formula in CSS and on a canvas, so the two agree
 * (https://www.w3.org/TR/compositing-1/#blendingoverlay).
 */
export interface Coat {
  shade: string;
  blend: "overlay" | "normal";
  /** From 0 to 1. */
  strength: number;
  /** False when DVLA has no colour that we know. The words beside the picture must then not speak of its paint. */
  isRecorded: boolean;
  /** A thin line round the car: light round dark paint on a dark page, dark round pale paint on a light page. */
  edge: "light" | "dark" | null;
}

/** From 0 for black to 1 for white, as in WCAG. */
function lightnessOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function coatFor(dvlaColour: string | null | undefined, archetype?: VehicleArchetype): Coat {
  const shade = paintFor(dvlaColour, archetype);
  // Half as strong, so that the doors and the bonnet still show, with little shine.
  if (!shade)
    return { shade: NEUTRAL_PAINT, blend: "normal", strength: 0.5, isRecorded: false, edge: null };
  const lightness = lightnessOf(shade);
  return {
    shade,
    blend: "overlay",
    strength: 1,
    isRecorded: true,
    edge: lightness < 0.09 ? "light" : lightness > 0.42 ? "dark" : null,
  };
}
