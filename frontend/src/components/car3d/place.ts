import { sentenceCase } from "@/lib/vehicles/carName";

export type Side = "nearside" | "offside";
export type End = "front" | "rear";

/** What an MOT item says about where it is. Null means the text does not say. */
export interface Place {
  side: Side | "both" | null;
  end: End | null;
}

// Testers write the side in full or as a code: "nearside", "near-side", "N/S", "NSF", "n/side".
const NEARSIDE = /\bnear[\s-]?side\b|\bn\/side\b|\bn[./]?s(?:[./]?[fr])?\b/i;
const OFFSIDE = /\boff[\s-]?side\b|\bo\/side\b|\bo[./]?s(?:[./]?[fr])?\b/i;
const FRONT = /\bfront\b|\b[no][./]?s[./]?f\b/i;
const REAR = /\brear\b|\b[no][./]?s[./]?r\b/i;
// "Left" can mean remaining and "right" can be a direction, so they count only beside a word that
// makes them a place: "right hand", "left rear", "front right", "right sill".
const PART =
  "hand(?![\\s-]?drive)|side|front|rear|sill|mirror|door|wheel|tyre|brake|headlamp|headlight|lamp|indicator";
const LEFT = new RegExp(
  `(?<!mm\\s|%\\s)\\bleft[\\s-]?(?:${PART})|\\b(?:front|rear)[\\s-]left\\b`,
  "i",
);
const RIGHT = new RegExp(`\\bright[\\s-]?(?:${PART})|\\b(?:front|rear)[\\s-]right\\b`, "i");
// Where a beam points or a car pulls is not where the fault is.
const MOVES = /\b(?:aim\w*|beam|kick\w*|pull\w*|drift\w*|veer\w*)\b/i;
const DIRECTION =
  /\b(?:to|towards|too far)\s+(?:the\s+)?(?:left|right|near[\s-]?side|off[\s-]?side|[no]\/?s)\b/gi;
// "Front brake pads wearing thin both (1.1.13)" and "both front tyres" mean the two sides.
const BOTH = /\bboth\s*(?:$|[(.,;])|\bboth\s+(?:sides|(?:front|rear)(?!\s*(?:and|&|\/)))\b/i;
// Cars have these lamps at both ends, so the zone alone does not say which.
const LAMP_AT_EITHER_END = /\b(?:indicators?|fog lamps?|position lamps?)\b/i;
const HEADLAMP = /\b(?:headlamps?|headlights?|dipped beam|main beam)\b/i;

/**
 * Reads only the tester's words. Anything unclear gives null, and the page says the side is not
 * given. ClassifyZone in the API (DvsaMotContracts.cs) reads sides the same way for the zone name:
 * change both together.
 */
function sideIn(text: string): Place["side"] {
  const words = MOVES.test(text) ? text.replace(DIRECTION, "") : text;
  const near = NEARSIDE.test(words) || LEFT.test(words);
  const off = OFFSIDE.test(words) || RIGHT.test(words);
  if (near || off) return near && off ? "both" : near ? "nearside" : "offside";
  return BOTH.test(words) ? "both" : null;
}

/** An exhaust, oil, coolant and a battery can each be anywhere along the car. */
const isAlongTheCar = (zone: string) => zone === "engine_bay" || zone === "exhaust_emissions";

// These texts name many parts, so for them an end counts only where it is clearly the car's: in the
// first words, in "rear of vehicle", in "at the rear", or straight after the fault ("leaking rear").
const FIRST_WORDS =
  /^(?:(?:(?:near|off)[\s-]?side|[no]\/side|[no][./]?s(?:[./]?[fr])?|front|rear|left|right|hand|side|both|inner|outer|upper|lower|and|to)\b(?!\s+of\b)[\s,/&-]*)+/i;
const END = "(?:front|rear|[no][./]?s[./]?[fr])";
const END_OF_CAR = new RegExp(
  [
    `\\b${END}\\s+of\\s+(?:the\\s+)?(?:vehicle|car|underside|(?:exhaust\\s+)?system)\\b`,
    `\\b(?:at|on|to|towards)\\s+(?:the\\s+)?(?:(?:near|off)[\\s-]?side\\s+)?${END}(?=\\s*(?:[,.;()]|$))`,
    // "Gearbox rear" is the rear of the gearbox.
    `(?:[,.;)]|\\b(?:leak\\w*|blow\\w*|holed|corroded|insecure|excessive))\\s*(?:(?:near|off)[\\s-]?side\\s+)?\\b${END}(?=\\s*(?:[,.;()]|$))`,
    // The rear silencer is the last one.
    "\\brear[\\s-]?(?:box(?:es)?|silencers?)\\b",
  ].join("|"),
  "gi",
);

const BOTH_ENDS = new RegExp(`\\b${END}\\s*(?:and|or|to|&|/)\\s*(?:the\\s+)?${END}\\b`, "i");

const hasEnd = (words: string) => FRONT.test(words) || REAR.test(words);
const firstWords = (text: string) => FIRST_WORDS.exec(text)?.[0] ?? "";

// A tester adds words after the rule number, or before it with a capital: "gases Rear box (6.1.2 (a))".
const NOTE_START =
  /\(\d+(?:\.\d+)+\s*(?:\([a-z]+\)\s*)*\)[\s-]*|(?<=[a-z])\s(?=[A-Z][a-z][^()]*\(\d+\.)/;

/** The words of the record, then the tester's own. Each starts with a place or the part at fault. */
function partsOf(text: string): string[] {
  const first = firstWords(text);
  const [record, ...notes] = text.slice(first.length).split(NOTE_START);
  return [first + record, ...notes];
}

/** The words that can give the end of the car. The first words win. */
function endWords(zone: string, text: string): string {
  if (!isAlongTheCar(zone)) return text;
  return (
    partsOf(text).map(firstWords).find(hasEnd) ??
    BOTH_ENDS.exec(text)?.[0] ??
    (text.match(END_OF_CAR) ?? []).join(" ")
  );
}

function endIn(zone: string, text: string): End | null {
  const words = endWords(zone, text);
  const front = FRONT.test(words);
  const rear = REAR.test(words);
  if (front || rear) {
    const end = front && rear ? null : front ? "front" : "rear";
    return isAlongTheCar(zone) && end && joinsAnotherPlace(text, end) ? null : end;
  }
  if (zone === "front_lights" && LAMP_AT_EITHER_END.test(text) && !HEADLAMP.test(text)) return null;
  if (zone.startsWith("front")) return "front";
  return zone.startsWith("rear") ? "rear" : null;
}

export function placeOf(zone: string, text: string): Place {
  return { side: sideIn(text), end: endIn(zone, text) };
}

// A manifold is bolted to the engine, and the engine is under the bonnet of all our shapes.
const ENGINE =
  "(?:manifolds?|engine(?!(?:\\s*(?:/|&|and)\\s*\\w+)?\\s+(?:under[\\s-]?)?(?:covers?|trays?)\\b))\\b";
// "On engine start up" is a time, so after "on" the engine must end the phrase or name its own part.
const AT_ENGINE = `(?:manifolds?\\b|${ENGINE}(?=\\s*(?:[,.;()/&]|\\s-|$|(?:and|to|front|rear|back|block|sump|oil|gasket|joint|mount\\w*|bay|area|compartment|side|end)\\b)))`;
const TAILPIPE = "(?:tail[\\s-]?pipes?|(?:back|rear)[\\s-]?(?:box(?:es)?|silencers?))\\b";
const CENTRE = "(?:cent(?:re|er|ral)|middle|mid)\\b";

/** The part at fault comes first: "Engine oil leak", "Exhaust manifold leaking". */
const isAtFault = (part: string, words: string) =>
  new RegExp(`^(?:exhaust\\s+)?${part}`, "i").test(words.slice(firstWords(words).length));
const isPlace = (part: string, text: string) =>
  partsOf(text).some((words) => isAtFault(part, words)) ||
  new RegExp(`\\b(?:from|at|on|of)\\s+(?:the\\s+)?(?:exhaust\\s+)?${part}`, "i").test(text);

// "Front pipe and rear box" are two places, and one pin cannot stand at both.
const JOIN = "(?:\\b(?:and|plus|to)\\b|(?<!\\b[no])/|[&+,;.])\\s*(?:\\w+[\\s-]+){0,4}";
const PLACE_WORDS = new RegExp(
  `\\b(?:(?<rear>${TAILPIPE})|(?<centre>${CENTRE})|(?<engine>${AT_ENGINE})|(?<end>${END})\\b(?!\\s+of\\b))`,
  "gi",
);
const AFTER_JOIN = new RegExp(`${JOIN}$`, "i");
const JOINED = new RegExp(`^(?:\\s+\\w+){0,2}\\s*${JOIN}$`, "i");

// "Engine front and rear mountings": these are the ends of the engine.
const END_OF_ENGINE = /^\s*(?:$|[,.;()&/]|(?:and|or|to|engine|mount\w*)\b)/i;

/** With no end, only two places beside each other count: "manifold and rear box". */
function joinsAnotherPlace(text: string, end: End | null): boolean {
  const namesEngine = new RegExp(`\\b${AT_ENGINE}`, "i").test(text);
  let last: { place: string; until: number } | null = null;
  for (const { 0: words, index, groups } of text.matchAll(PLACE_WORDS)) {
    const place = groups?.centre
      ? "centre"
      : groups?.engine || (groups?.end && FRONT.test(words))
        ? "front"
        : "rear";
    const before = text.slice(0, index);
    // ", engine oil level ok" is a remark and not a second place.
    const isRemark = /^engine/i.test(words) && /[,.;]\s*$/.test(before);
    const isOfEngine =
      namesEngine &&
      groups?.end !== undefined &&
      END_OF_ENGINE.test(text.slice(index + words.length)) &&
      !/\b(?:at|on|the)\s+$/i.test(before);
    if (isOfEngine) continue;
    if (!isRemark) {
      if (end && place !== end && AFTER_JOIN.test(before)) return true;
      if (last && last.place !== place && JOINED.test(before.slice(last.until))) return true;
    }
    last = { place, until: index + words.length };
  }
  return false;
}

const SAYS_CENTRE = new RegExp(`\\b${CENTRE}`, "i");

/** A tester measures these at the tailpipe. Smoke from a hole is not a reading. */
const isReading = (text: string) =>
  /\b(?:monoxide|co|hydrocarbons?|content|analysis|smoke|opacity|readings?|emissions? (?:tests?|levels?|limits?|readings?|exceeds?))\b/i.test(
    text,
  ) && !/\b(?:leak\w*|insecure|missing|blow\w*|holed?|corro\w*)\b/i.test(text);

/**
 * The end of the car that the pin goes to. The engine and the tailpipe each have one place, which can
 * differ from the end in words: "Rear engine mounting" is under the bonnet.
 */
export function markedEnd(zone: string, text: string): End | null {
  if (!isAlongTheCar(zone)) return placeOf(zone, text).end;
  const { end, isAssumed } = firstPlace(zone, text);
  // An end that we took from the part gives way to the tester's words. An end that the words give stays (#459).
  if (isAssumed && end && isDenied(text, end)) return null;
  return joinsAnotherPlace(text, end) ? null : end;
}

// Where on the car a tester says the fault is.
const WHERE = "(?:front|rear|back|middle|cent(?:re|er)|mid|[no][./]?s[./]?[fr])\\b";
const SIDE = "(?:(?:near|off)[\\s-]?side|[no]\\/side|[no]\\/?s|left|right)";
const AT = `${WHERE}(?:[\\s-]+(?:end|${SIDE})\\b)*`;
const PREPOSITION = "(?:at|on|in|to|towards?|from|under(?:neath)?)\\s+(?:the\\s+)?";
// "Rear of vehicle engine bay" is a place at the engine.
const OF_THE_CAR = `\\s+of\\s+(?:the\\s+)?(?:vehicle|car|underside|(?:exhaust\\s+)?system)\\b(?!\\s+engine\\b)`;
/** Nothing but a place: "at the rear", "back of vehicle". */
const ONLY_A_PLACE = new RegExp(
  `^\\s*(?:${PREPOSITION})?(?:${SIDE}\\s+)?${AT}(?:${OF_THE_CAR})?(?:\\s+${SIDE})?\\s*$`,
  "i",
);
// In the words about the fault itself. After a mounting, a bare "rear" is the mounting at the rear.
const OF_THE_FAULT = [`\\b${AT}${OF_THE_CAR}`, `\\b${PREPOSITION}(?:${SIDE}\\s+)?${AT}\\s*$`];
const AFTER_THE_FAULT = `\\b(?:leak\\w*|blow\\w*|holed|corroded|excessive)\\s+(?:${SIDE}\\s+)?${AT}\\s*$`;

// A rule number and DVSA's "but not excessive" say nothing about a place.
const NO_PLACE = /\(\d+(?:\.\d+)+\s*(?:\([a-z]+\)\s*)*\)|,?\s*but not excessive/gi;
// Where the words about one part end and the next begin. The dots of "n.s.r" end nothing.
// "Front and rear" is one pair of words.
const NEXT_PART =
  /[,;.](?!\w)|[()]|\s-\s|(?:[&+]|\band\b)(?!\s*(?:front|rear|back)\s*(?:$|[,.;()]))/i;

/**
 * The text puts the fault at another end of the car, or in its middle. Only the words about the fault count,
 * and a place that stands alone: "rear of vehicle corroded" is about another part.
 */
function isDenied(text: string, end: End): boolean {
  const isMounting = /\bmount/i.test(text);
  const [fault = "", ...others] = text.replace(NO_PLACE, " ").split(NEXT_PART);
  const patterns = isMounting ? OF_THE_FAULT : [...OF_THE_FAULT, AFTER_THE_FAULT];
  const said = [
    ...(fault.trim().match(new RegExp(patterns.join("|"), "gi")) ?? []),
    ...others.filter(
      (words) => ONLY_A_PLACE.test(words) && !(isMounting && /^\s*rear\s*$/i.test(words)),
    ),
  ];
  return said.some((words) => {
    const isFront = FRONT.test(words);
    const isRear = REAR.test(words) || /\bback\b/i.test(words);
    return end === "front" ? isRear || !isFront : isFront || !isRear;
  });
}

interface FirstPlace {
  end: End | null;
  /** The words give no end: it is where the part is on most cars. */
  isAssumed: boolean;
}

function firstPlace(zone: string, text: string): FirstPlace {
  const { end } = placeOf(zone, text);
  const written = { end, isAssumed: false };
  const atEngine: FirstPlace = { end: "front", isAssumed: true };
  for (const [index, words] of partsOf(text).entries()) {
    if (isAtFault(index === 0 ? ENGINE : AT_ENGINE, words)) return atEngine;
    if (hasEnd(firstWords(words))) return written;
  }
  if (isPlace(AT_ENGINE, text)) return atEngine;
  if (zone === "engine_bay" || hasEnd(endWords(zone, text))) return written;
  return isPlace(TAILPIPE, text) || isReading(text)
    ? { end: "rear", isAssumed: true }
    : { end: null, isAssumed: false };
}

/**
 * An exhaust runs along the car, and oil can leak at either end. With no front or rear in the text,
 * the pin goes under the middle of the car and not on the tailpipe or the engine.
 */
export const isUnderMiddle = (zone: string, text: string): boolean =>
  isAlongTheCar(zone) && markedEnd(zone, text) === null;

const list = (numbers: readonly string[]) =>
  `${numbers.length > 1 ? "items" : "item"} ${new Intl.ListFormat("en-GB").format(numbers)}`;

/** "Rear view mirror" alone is the one inside. With a side, or a door, it is outside. */
export function isInteriorMirror(zone: string, text: string): boolean {
  if (zone !== "mirrors") return false;
  if (/\b(?:interior|inside)\b/i.test(text)) return true;
  return (
    /\brear[\s-]?view\b/i.test(text) &&
    !/\b(?:door|exterior|wing)\b/i.test(text) &&
    sideIn(text) === null
  );
}

export const isPlateLamp = (zone: string, text: string): boolean =>
  zone === "rear_lights" && /\bplate\b/i.test(text);

export const isHighStopLamp = (zone: string, text: string): boolean =>
  zone === "rear_lights" && /\b(?:high[\s-]?level|cent(?:re|er))\b/i.test(text);

/** A car has one of these, so the page must not say that a side is missing. */
const hasOnlyOne = (zone: string, text: string) =>
  isInteriorMirror(zone, text) || isPlateLamp(zone, text) || isHighStopLamp(zone, text);

const IN_THE_MIDDLE = "Those pins are in the middle.";

interface NotedItem {
  number: number;
  zone: string;
  label: string;
  place: Place;
}

/** Says which details the MOT text leaves out, for parts that can be in more than one place. */
export function placeNotes(items: readonly NotedItem[], whereTheyGo = IN_THE_MIDDLE): string[] {
  if (whereTheyGo === IN_THE_MIDDLE) return notesFor(items, whereTheyGo);
  // A picture shows most pins at the end you can see, but these are in the middle there too.
  const inMiddle = ({ zone, label }: NotedItem) => isUnderMiddle(zone, label);
  return [
    ...notesFor(
      items.filter((item) => !inMiddle(item)),
      whereTheyGo,
    ),
    ...notesFor(items.filter(inMiddle), IN_THE_MIDDLE),
    ...hiddenNote(items.filter((item) => inMiddle(item) && item.place.side === "offside")),
  ];
}

/** Its true place is behind the front wheel, where the pin would seem to be on the wheel. */
const hiddenNote = (items: readonly NotedItem[]): string[] =>
  items.length === 0
    ? []
    : [
        `${sentenceCase(list(items.map(({ number }) => String(number))))} ${items.length > 1 ? "are" : "is"} on the offside, which this picture hides.`,
      ];

function notesFor(items: readonly NotedItem[], whereTheyGo: string): string[] {
  const noSide: string[] = [];
  const bothSides: string[] = [];
  const noEnd: string[] = [];
  const notSure: string[] = [];
  items.forEach(({ number: value, zone, label, place }) => {
    if (hasOnlyOne(zone, label)) return;
    const number = String(value);
    const atEachWheel = /brake|tyre|suspension|lights/.test(zone);
    const onEachSide = atEachWheel || zone === "mirrors" || /\bsills?\b/i.test(label);
    if (onEachSide && place.side === null) noSide.push(number);
    if (onEachSide && place.side === "both") bothSides.push(number);
    // A sill runs along the car, so its middle is a fair place. A sub-frame is at one end.
    const isUnderneath = zone === "chassis_underbody" && !onEachSide;
    if (isUnderMiddle(zone, label)) {
      const joins = joinsAnotherPlace(label, null);
      const namesBoth = FRONT.test(label) && REAR.test(label);
      if (namesBoth && (joins || hasEnd(endWords(zone, label)))) noEnd.push(number);
      else if (joins || hasEnd(label) || !partsOf(label).some((words) => isAtFault(CENTRE, words)))
        notSure.push(number);
    } else if ((atEachWheel || (isUnderneath && !SAYS_CENTRE.test(label))) && place.end === null) {
      noEnd.push(number);
    }
  });
  const notes: string[] = [];
  if (noSide.length > 0) notes.push(`The MOT text does not give the side for ${list(noSide)}.`);
  if (bothSides.length > 0) notes.push(`The MOT text names both sides for ${list(bothSides)}.`);
  if (noEnd.length > 0) {
    notes.push(`The MOT text does not say front or rear for ${list(noEnd)}, or names both.`);
  }
  // We can miss a wording, so this speaks for us and not for the record.
  if (notSure.length > 0) {
    const verb = notSure.length > 1 ? "are" : "is";
    notes.push(
      `We could not tell from the MOT text which end of the car ${list(notSure)} ${verb} at.`,
    );
  }
  if (notes.length > 0) notes.push(whereTheyGo);
  return notes;
}
