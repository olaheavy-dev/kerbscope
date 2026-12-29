import { paintFor } from "@/components/car3d/paint";

const ILLUSTRATION = "An illustration, not this car.";
const PAINT = "The paint is close to the colour that DVLA records.";

/** The words beside a picture of a checked car. They speak of the paint only when DVLA has a colour that we know. */
export const pictureWords = (
  dvlaColour: string | null | undefined,
  start = ILLUSTRATION,
): string => (paintFor(dvlaColour) ? `${start} ${PAINT}` : start);

/** The same words for a car that stays grey, because a file did not load. They must not speak of its paint. */
export const withoutPaintWords = (words: string): string => words.replace(` ${PAINT}`, "");
