/** What a box for a number plate says when it is empty. */
export const PLATE_NEEDED = "Enter a number plate, so we know which car to check.";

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
  // A phone starts with a capital: "Yp17 kri".
  const isOneCase =
    letters === letters.toUpperCase() || letters.slice(1) === letters.slice(1).toLowerCase();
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
  // "YP17 KRI." and "YP17 KRI?" ask for nothing more than the plate.
  const alone = typed
    .replace(/[\s.,!?]+$/, "")
    .replace(/^(?:(?:please|check|look up|my|the|this|car)\b\s*)+/i, "");
  const plain = plainPlate(alone);
  if (/^[a-z\d\s-]+$/i.test(alone) && WHOLE.some((style) => style.test(plain)) && isPlate(alone)) {
    return { plate: plain, question: "" };
  }
  const plate = platesInASentence(typed)[0];
  return plate ? { plate: plate.plain, question: typed } : null;
}

export interface FoundPlate {
  plain: string;
  at: number;
  end: number;
  /** "AB12 CDE". An older style can also be a model name. */
  isCurrentStyle: boolean;
}

/** Every plate in a sentence, the clearest style first. No plate starts inside another one. */
export function platesInASentence(text: string): FoundPlate[] {
  const found: FoundPlate[] = [];
  for (const style of [IN_A_SENTENCE, OLDER_IN_A_SENTENCE, NORTHERN_IRELAND_IN_A_SENTENCE]) {
    for (const { 0: match, index: at } of text.matchAll(style)) {
      const end = at + match.length;
      if (isPlate(match) && !found.some((other) => at < other.end && end > other.at)) {
        found.push({ plain: plainPlate(match), at, end, isCurrentStyle: style === IN_A_SENTENCE });
      }
    }
  }
  return found;
}

/** Every style from its first letter on, and the styles before 1963: "ABC 123" and "123 ABC". */
const PLATE_SO_FAR = [
  /^[a-z]{1,3}\d{0,4}$/,
  /^\d{1,4}[a-z]{0,3}$/,
  /^[a-z]{2}\d{2}[a-z]{1,3}$/,
  /^[a-z]\d{1,3}[a-z]{1,3}$/,
  /^[a-z]{3}\d{1,3}[a-z]$/,
];
/** A fault code from the car's computer, such as "P0420" or "P20EE". */
const FAULT_CODE = /^[pbcu][0-3][\da-f]{3}$/;

/** True while the words can still become a number plate, so the box can look like one. */
export function canBecomePlate(text: string): boolean {
  if (/[^a-z\d\s-]/i.test(text)) return false;
  const [first, ...rest] = text
    .toLowerCase()
    .trimStart()
    .split(/[\s-]+/);
  // "My " starts a question. "MY 17" is a plate again.
  if (rest.length > 0 && (WORDS.has(first!) || SHORT_WORDS.has(first!)) && !/^\d/.test(rest[0]!)) {
    return false;
  }
  const plain = plainPlate(text).toLowerCase();
  return !FAULT_CODE.test(plain) && PLATE_SO_FAR.some((style) => style.test(plain));
}

/** Today's style, with any ending: "YP17 CAR" is a plate. DVLA gives no I or Q at the start: "is 45 mpg". */
const CURRENT = /^[a-hj-pr-y]{2}\d{2}[a-z]{3}$/i;
/** Letters beside numbers: an older plate, one with a mistake, or a model, a form or a unit. */
const LETTERS_AND_NUMBERS = /^(?:[a-z]{1,3}\d{1,4}[a-z]{0,4}|\d{1,4}[a-z]{1,3})$/i;

/**
 * What a box that waits for a number plate holds. "unclear" is for words such as "V5C", "A4" and "123 ABC",
 * which can be a plate or a question. Only the person knows, so we ask them, and send it nowhere before that.
 */
export function readPlateBox(text: string): { kind: "plate" | "unclear"; plate: string } | null {
  const found = findPlate(text);
  if (found) return found.question ? null : { kind: "plate", plate: found.plate };
  const plate = plainPlate(text);
  if (/[£?%]/.test(text) || FAULT_CODE.test(plate.toLowerCase())) return null;
  if (CURRENT.test(plate)) return { kind: "plate", plate };
  return LETTERS_AND_NUMBERS.test(plate) ? { kind: "unclear", plate } : null;
}
