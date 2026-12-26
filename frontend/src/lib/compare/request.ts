import { type FoundPlate, plainPlate, platesInASentence } from "@/lib/vehicles/plate";

/** What a message asks us to compare: two plates, or a form. `plate` is the car it names, or null for the open car. */
export type CompareRequest = { plates: [string, string] } | { plate: string | null };

/** Model and engine names in the shape of an older plate: "A4 TDI", "GLC 220D". A real plate with these letters
 * can still go into the form. */
const MODEL =
  /^(?:amg|cla|clk|cls|eq[abces]|gla|glb|glc|gle|glk|gls|slc|slk|bmw)|(?:amg|awd|cdi|csl|cvt|dci|dsg|fsi|fwd|gdi|gtd|gte|gti|hdi|hev|jcw|lci|mpv|rwd|suv|tdi|thp|tsi|vti)$/i;
/** The words that can stand between two plates in a comparison. "or a C220 CDI" is about a model. */
const JOINS =
  /^\s*(?:,|&|(?:,\s*)?(?:or|and|with|to|against|v|vs|vs\.|versus|(?:is\s+)?(?:better|worse)\s+than|compared?\s+(?:with|to|against)))\s*$/i;
/** "YP17 KRI, F30 LCI, ok?" joins two things too, so the message must also say that it compares. */
const COMPARES =
  /\b(?:compar(?:e|es|ed|ing|ison)|or|vs?|versus|better|worse|best|which|between|difference)\b/i;
/** A message that asks for a comparison and nothing else. The plates are not in it any more. */
const ONLY_COMPARE =
  /^(?:(?:please|can you|could you)\s+)?(?:compare|how (?:does|do)(?: (?:it|this|my|the|car))* compare)(?:\s+(?:two|2|it|this|my|mine|the|a|one|car|cars|with|to|and|against|another|other|please))*$/i;

const isSure = ({ isCurrentStyle, plain }: FoundPlate) => isCurrentStyle || !MODEL.test(plain);

/** The first two different plates. An older style can be a model name, so it needs a joining word beside it. */
function twoPlates(text: string): [string, string] | null {
  const found = platesInASentence(text)
    .filter(isSure)
    .sort((one, other) => one.at - other.at);
  const rest = withoutPlates(text, found);
  const isOnlyPlates = rest === "";
  for (const [index, one] of found.entries()) {
    for (const [step, two] of found.slice(index + 1).entries()) {
      if (one.plain === two.plain) continue;
      const areCurrent = one.isCurrentStyle && two.isCurrentStyle;
      const areJoined =
        step === 0 && COMPARES.test(rest) && JOINS.test(text.slice(one.end, two.at));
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
  const found = platesInASentence(text)
    .filter(isSure)
    .sort((one, other) => one.at - other.at);
  const rest = withoutPlates(text, found);
  if (!ONLY_COMPARE.test(rest)) return null;
  const [plate = null, second] = new Set(found.map(({ plain }) => plain));
  // "Compare YP17 KRI with my A123 BCD" names both, so the open car has no part in it.
  if (plate && second) return { plates: [plate, second] };
  if (!plate || plate === openPlate) return { plate: null };
  // "Compare LD21 VWI with another car" is not about the open car.
  const isOpenCar = openPlate && !/\b(?:another|other)\b/i.test(rest);
  return isOpenCar ? { plates: [plainPlate(openPlate), plate] } : { plate };
}
