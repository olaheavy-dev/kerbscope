export const plainPlate = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();

// The styles since 1963: "AB12 CDE", "A123 BCD" and "ABC 123D", and "ABZ 1234" from Northern Ireland,
// which always has an I or a Z. People also type hyphens and extra spaces.
const WHOLE = [
  /^[a-z]{2}\d{2}[a-z]{3}$/i,
  /^[a-z]\d{1,3}[a-z]{3}$/i,
  /^[a-z]{3}\d{1,3}[a-z]$/i,
  /^(?=[a-z]*[iz])[a-z]{2,3}\d{1,4}$/i,
];
const IN_A_SENTENCE = /\b[a-z]{2}\d{2}[\s-]*[a-z]{3}\b/gi;
/** Older styles can look like a road, a fuel or a part, so a sentence needs them in capitals. */
const OLDER_IN_A_SENTENCE = /\b(?:[A-Z]\d{1,3}[\s-]*[A-Z]{3}|[A-Z]{3}[\s-]*\d{1,3}[A-Z])\b/g;

/** "SW19 for" is a place and a word. "BMW 320D" is a model. */
const WORDS = new Set(
  (
    "abs age ago all and any are bad been big bit but buy can car cat cost day did due end far few fix for " +
    "fee fit fix gas get got had has her him his how its job let lot low mot mum near new nor not now off " +
    "oil old one our out own pay per put ran rim run sat saw say see she sit six sun tax ten the too top " +
    "try two use van ved via was way wet who why with won yes yet you"
  ).split(" "),
);
const NAMES = /^(?:bmw|byd|cdi|daf|gti|gwm|ion|kia|ldv|lti|mot|rio|sri|tdi|tsi|tvr|vin|zoe)/i;

function isPlate(text: string): boolean {
  const letters = text.replace(/[^a-z]/gi, "");
  // Someone who writes "SW19 for" or "BD18 van" writes a plate and a word, not one plate.
  const isOneCase = letters === letters.toUpperCase() || letters === letters.toLowerCase();
  const isJoined = !/[\s-]/.test(text);
  return !NAMES.test(text) && (isJoined || (isOneCase && !WORDS.has(text.slice(-3).toLowerCase())));
}

/** The number plate in what a person typed, and their question, or "" when there is only a plate. */
export function findPlate(text: string): { plate: string; question: string } | null {
  const typed = text.trim();
  const alone = typed.replace(/^(?:(?:please|check|look up|my|the|this|car)\b\s*)+/i, "");
  const plain = plainPlate(alone);
  if (/^[a-z\d\s-]+$/i.test(alone) && WHOLE.some((style) => style.test(plain)) && isPlate(alone)) {
    return { plate: plain, question: "" };
  }
  const found = [
    ...(typed.match(IN_A_SENTENCE) ?? []),
    ...(typed.match(OLDER_IN_A_SENTENCE) ?? []),
  ];
  const plate = found.find(isPlate);
  return plate ? { plate: plainPlate(plate), question: typed } : null;
}
