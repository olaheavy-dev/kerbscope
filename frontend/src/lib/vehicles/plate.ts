export const plainPlate = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();

// The styles since 1963: "AB12 CDE", "A123 BCD" and "ABC 123D", and "ABZ 1234" from Northern Ireland,
// which always has an I or a Z. People also type hyphens and extra spaces.
const WHOLE = [
  /^[a-z]{2}\d{2}[a-z]{3}$/i,
  /^[a-z]\d{1,3}[a-z]{3}$/i,
  /^[a-z]{3}\d{1,3}[a-z]$/i,
  /^(?=[a-z]*[iz])[a-z]{2,3}\d{1,4}$/i,
];
const IN_A_SENTENCE = /\b[a-z]{2}[\s-]*\d{2}[\s-]*[a-z]{3}\b/gi;
/** Without capitals, only a Z makes a Northern Ireland plate clear: "did 2000" has an I too. */
const NORTHERN_IRELAND_IN_A_SENTENCE =
  /\b(?:(?=[A-Z]*[IZ])(?:[A-Z]{3}[\s-]*\d{1,4}|[A-Z]{2}[\s-]*\d{3,4})|(?=[a-z]*z)[a-z]{3}[\s-]*\d{3,4})\b/g;
/** Older styles can look like a road, a fuel or a part, so a sentence needs them in capitals. */
const OLDER_IN_A_SENTENCE = /\b(?:[A-Z]\d{1,3}[\s-]*[A-Z]{3}|[A-Z]{3}[\s-]*\d{1,3}[A-Z])\b/g;

/** "SW19 for" is a place and a word. "is 45 mpg" is an amount. "BMW 320D" is a model. */
const WORDS = new Set(
  (
    "abs age ago air all and any are bad been big bit but buy can car cat cost day did due end far few fix for " +
    "amp bhp gbp hrs kwh min mpg mph psi yrs fee fit fix gas get got had has her him his how its job let lot low mot mum near new nor not now off " +
    "oil old one our out own pay per put ran rim run sat saw say see she sit six sun tax ten the too top " +
    "try two use van ved via was way wet who why with won yes yet you"
  ).split(" "),
);
const SHORT_WORDS = new Set(
  "am an as at be by do go he hi id if in is it ix me my no of ok on or so to up us we zs".split(
    " ",
  ),
);
const NAMES =
  /^(?:bmw|byd|cdi|daf|dci|fsi|gdi|gti|gwm|hdi|ion|kia|ldv|lti|mot|rio|sri|sxi|tdi|tsi|tvr|vin|vti|zoe)/i;

function isPlate(text: string): boolean {
  const letters = text.replace(/[^a-z]/gi, "");
  // Someone who writes "SW19 for" or "BD18 van" writes a plate and a word, not one plate.
  const isOneCase = letters === letters.toUpperCase() || letters === letters.toLowerCase();
  const isJoined = !/[\s-]/.test(text);
  const groups = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const isWords =
    groups.some((group) => WORDS.has(group)) ||
    // "MY 17 KRI" in capitals is a plate, but "IN 2019" is not.
    (/^(?:[a-z]{2}[\s-]|[A-Z]{2}[\s-]*\d+$)/.test(text) && SHORT_WORDS.has(groups[0]!));
  return !NAMES.test(text) && (isJoined || (isOneCase && !isWords));
}

/** The number plate in what a person typed, and their question, or "" when there is only a plate. */
export function findPlate(text: string): { plate: string; question: string } | null {
  const typed = text.trim();
  const alone = typed.replace(/^(?:(?:please|check|look up|my|the|this|car)\b\s*)+/i, "");
  const plain = plainPlate(alone);
  if (/^[a-z\d\s-]+$/i.test(alone) && WHOLE.some((style) => style.test(plain)) && isPlate(alone)) {
    return { plate: plain, question: "" };
  }
  const plate = platesInASentence(typed)[0];
  return plate ? { plate: plate.plain, question: typed } : null;
}

/** Every plate in a sentence, the clearest style first. No plate starts inside another one. */
function platesInASentence(text: string): { plain: string; at: number }[] {
  const found: { plain: string; at: number; end: number }[] = [];
  for (const style of [IN_A_SENTENCE, OLDER_IN_A_SENTENCE, NORTHERN_IRELAND_IN_A_SENTENCE]) {
    for (const { 0: match, index: at } of text.matchAll(style)) {
      const end = at + match.length;
      if (isPlate(match) && !found.some((other) => at < other.end && end > other.at)) {
        found.push({ plain: plainPlate(match), at, end });
      }
    }
  }
  return found;
}

/** The first two different number plates that a person typed, in their order, or null. */
export function findTwoPlates(text: string): [string, string] | null {
  const plates = platesInASentence(text)
    .sort((one, other) => one.at - other.at)
    .map(({ plain }) => plain);
  const second = plates.find((plate) => plate !== plates[0]);
  return second ? [plates[0]!, second] : null;
}
