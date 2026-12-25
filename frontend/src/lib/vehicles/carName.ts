// DVLA and DVSA send names in capitals. These rules only change how they look.

/** Short names that are words, not initials. */
const WORDS = new Set([
  "KIA",
  "KA",
  "UP",
  "RIO",
  "ZOE",
  "ION",
  "FOX",
  "ACE",
  "AIR",
  "ONE",
  "NEW",
  "PRO",
  "VAN",
  "POP",
]);
/** Longer names that are initials. */
const INITIALS = new Set(["TDCI", "CDTI", "TFSI", "HDPI"]);

function plainWord(word: string): string {
  const letters = word.replace(/[^A-Z0-9]/g, "");
  if (/\d/.test(word) || INITIALS.has(letters)) return word;
  if (!WORDS.has(letters) && (letters.length <= 3 || !/[AEIOUY]/.test(word))) return word;
  return word.charAt(0) + word.slice(1).toLowerCase();
}

/** "FORD FIESTA" as "Ford Fiesta", and "BMW 3 SERIES" as "BMW 3 Series". Other text is unchanged. */
export function plainName(text: string): string {
  return /[a-z]/.test(text) ? text : text.replace(/[^\s\-/.]+/g, plainWord);
}

/** "2017 Ford Fiesta". A part that DVLA does not know is left out. */
export function carName(vehicle: {
  yearOfManufacture: number | null;
  make: string;
  model: string;
}): string {
  const known = (name: string) => (/^unknown$/i.test(name.trim()) ? null : plainName(name.trim()));
  return (
    [vehicle.yearOfManufacture, known(vehicle.make), known(vehicle.model)]
      .filter(Boolean)
      .join(" ") || "This car"
  );
}

/** "HYBRID ELECTRIC" as "Hybrid electric". */
export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}
