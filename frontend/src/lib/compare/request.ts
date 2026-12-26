import { type FoundPlate, plainPlate, platesInASentence } from "@/lib/vehicles/plate";

/** What a message asks us to compare: two plates, or a form. `plate` is the car it names, or null for the open car. */
export type CompareRequest = { plates: [string, string] } | { plate: string | null };

/** Model and engine names in the shape of an older plate: "A4 TDI", "GLC 220D". A real plate with these letters
 * can still go into the form. */
const MODEL =
  /^(?:cla|clk|cls|gla|glb|glc|gle|gls|slk|bmw)|(?:amg|awd|cdi|cvt|dci|dsg|fsi|fwd|gdi|gtd|gte|gti|hdi|hev|mpv|rwd|suv|tdi|tsi|vti)$/i;
/** The words that can stand between two plates in a comparison. "or a C220 CDI" is about a model. */
const JOINS =
  /^\s*(?:,|&|(?:,\s*)?(?:or|and|with|to|against|v|vs|vs\.|versus|(?:is\s+)?(?:better|worse)\s+than|compared\s+(?:with|to)))\s*$/i;
/** A message that asks for a comparison and nothing else. The plates are not in it any more. */
const ONLY_COMPARE =
  /^(?:(?:please|can you|could you)\s+)?(?:compare|how does (?:it|this|my car) compare)(?:\s+(?:two|2|it|this|my|the|a|one|car|cars|with|to|and|against|another|other|please))*$/i;

const isSure = ({ isCurrentStyle, plain }: FoundPlate) => isCurrentStyle || !MODEL.test(plain);

/** The first two different plates. An older style can be a model name, so it needs a joining word beside it. */
function twoPlates(text: string): [string, string] | null {
  const found = platesInASentence(text)
    .filter(isSure)
    .sort((one, other) => one.at - other.at);
  const isOnlyPlates = withoutPlates(text, found) === "";
  for (const [index, one] of found.entries()) {
    for (const [step, two] of found.slice(index + 1).entries()) {
      if (one.plain === two.plain) continue;
      const areCurrent = one.isCurrentStyle && two.isCurrentStyle;
      const areJoined = step === 0 && JOINS.test(text.slice(one.end, two.at));
      if (areCurrent || areJoined || isOnlyPlates) return [one.plain, two.plain];
    }
  }
  return null;
}

const withoutPlates = (text: string, found: readonly FoundPlate[]) =>
  found
    .toSorted((one, other) => other.at - one.at)
    .reduce((rest, { at, end }) => `${rest.slice(0, at)} ${rest.slice(end)}`, text)
    .replace(/[.,?!\s]+/g, " ")
    .trim();

/** Reads a comparison in what a person typed, or null when it is a question for the assistant. */
export function findComparison(text: string, openPlate?: string): CompareRequest | null {
  const plates = twoPlates(text);
  if (plates) return { plates };
  const found = platesInASentence(text).filter(isSure);
  const rest = withoutPlates(text, found);
  if (!ONLY_COMPARE.test(rest)) return null;
  const plate = found[0]?.plain ?? null;
  if (!plate || plate === openPlate) return { plate: null };
  // "Compare LD21 VWI with another car" is not about the open car.
  const isOpenCar = openPlate && !/\b(?:another|other)\b/i.test(rest);
  return isOpenCar ? { plates: [plainPlate(openPlate), plate] } : { plate };
}
