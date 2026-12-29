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
/** These parts are the rear end of an exhaust, so naming one says where it is. */
const TAILPIPE = /\bback[\s-]?box(?:es)?\b|\btail[\s-]?pipes?\b/i;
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

const isLeakOrExhaust = (zone: string) => zone === "engine_bay" || zone === "exhaust_emissions";

// "Rear of engine" and "silencer rear" are the rear of a part. The car and its exhaust run from end to
// end, so "rear of vehicle" and "rear of exhaust" are the rear of the car.
const END_OF_PART =
  /\b(?:front|rear|back)\s+of\s+(?!(?:(?:the|this)\s+)?(?:car|vehicle|exhaust(?!\s+\w*(?:manifold|silencer|box|flexi)))\b)/gi;
const PART_THEN_END =
  /\b(gearbox|transmission|sump|battery|radiator|silencer|resonator|convert[eo]r|catalyst|dpf|filter)\s+(?:front|rear|back)\b/gi;
const withoutPartEnds = (text: string) =>
  text.replace(END_OF_PART, "").replace(PART_THEN_END, "$1");

function endIn(zone: string, text: string): End | null {
  if (isOnEngine(zone, text)) return null;
  const words = isLeakOrExhaust(zone) ? withoutPartEnds(text) : text;
  const front = FRONT.test(words);
  const rear = REAR.test(words);
  if (front || rear) return front && rear ? null : front ? "front" : "rear";
  if (zone === "front_lights" && LAMP_AT_EITHER_END.test(text) && !HEADLAMP.test(text)) return null;
  if (zone === "exhaust_emissions" && TAILPIPE.test(text)) return "rear";
  if (zone.startsWith("front")) return "front";
  return zone.startsWith("rear") ? "rear" : null;
}

export function placeOf(zone: string, text: string): Place {
  return { side: sideIn(text), end: endIn(zone, text) };
}

const ENGINE_COVER =
  /\bengine\s+(?:(?:under|lower|upper|top|splash)[\s-]?)?(?:covers?|trays?|shields?|guards?)\b/gi;

/** An engine cover "fitted" beside a leak does not say where the leak is. */
const namesEngine = (text: string) =>
  /\bengine\b/i.test(/\bleak/i.test(text) ? text.replace(ENGINE_COVER, "") : text);

/** A tester measures these at the tailpipe. A leak or a loose part is not a reading. */
const isReading = (zone: string, text: string) =>
  zone === "exhaust_emissions" &&
  /\b(?:monoxide|co|hydrocarbons?|content|analysis|smoke|opacity|readings?|emits?|emissions? (?:tests?|levels?|limits?|readings?|exceeds?))\b/i.test(
    text,
  ) &&
  !/\b(?:leak\w*|insecure|missing)\b/i.test(text);

/** The engine is under the bonnet of all our shapes, and a manifold is bolted to it. */
const isOnEngine = (zone: string, text: string) =>
  isLeakOrExhaust(zone) &&
  !isReading(zone, text) &&
  (namesEngine(text) || (zone === "exhaust_emissions" && /\bmanifolds?\b/i.test(text)));

/** The end of the car that the pin goes to. A part can have one place without the text saying it. */
export function markedEnd(zone: string, text: string): End | null {
  if (isOnEngine(zone, text)) return "front";
  return placeOf(zone, text).end ?? (isReading(zone, text) ? "rear" : null);
}

/**
 * An exhaust runs along the car, and oil can leak at either end. With no front or rear in the text,
 * the pin goes under the middle of the car and not on the tailpipe or the engine.
 */
export const isUnderMiddle = (zone: string, text: string): boolean =>
  isLeakOrExhaust(zone) && markedEnd(zone, text) === null;

const CENTRE = /\b(?:cent(?:re|er|ral)|middle|mid)\b/i;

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
  const endOfPart: string[] = [];
  items.forEach(({ number: value, zone, label, place }) => {
    if (hasOnlyOne(zone, label)) return;
    const number = String(value);
    const atEachWheel = /brake|tyre|suspension|lights/.test(zone);
    const onEachSide = atEachWheel || zone === "mirrors" || /\bsills?\b/i.test(label);
    if (onEachSide && place.side === null) noSide.push(number);
    if (onEachSide && place.side === "both") bothSides.push(number);
    // A sill runs along the car, so its middle is a fair place. A sub-frame is at one end.
    const isUnderneath = zone === "chassis_underbody" && !onEachSide;
    const atEitherEnd = atEachWheel || isUnderneath || isUnderMiddle(zone, label);
    if (atEitherEnd && place.end === null && !(CENTRE.test(label) && !atEachWheel)) {
      const isEndOfPart = isUnderMiddle(zone, label) && withoutPartEnds(label) !== label;
      (isEndOfPart ? endOfPart : noEnd).push(number);
    }
  });
  const notes: string[] = [];
  if (noSide.length > 0) notes.push(`The MOT text does not give the side for ${list(noSide)}.`);
  if (bothSides.length > 0) notes.push(`The MOT text names both sides for ${list(bothSides)}.`);
  if (noEnd.length > 0) {
    notes.push(`The MOT text does not say front or rear for ${list(noEnd)}, or names both.`);
  }
  if (endOfPart.length > 0) {
    const verb = endOfPart.length > 1 ? "are" : "is";
    notes.push(`The MOT text does not say which end of the car ${list(endOfPart)} ${verb} at.`);
  }
  if (notes.length > 0) notes.push(whereTheyGo);
  return notes;
}
