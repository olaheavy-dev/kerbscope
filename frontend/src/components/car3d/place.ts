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
// "Kicks up to the right" is where a beam points, not which lamp it is.
const DIRECTION = /\b(?:to|towards|too far)\s+(?:the\s+)?(?:left|right)\b/gi;
// Cars have these lamps at both ends, so the zone alone does not say which.
const LAMP_AT_EITHER_END = /\b(?:indicators?|fog lamps?|position lamps?)\b/i;
const HEADLAMP = /\b(?:headlamps?|headlights?|dipped beam|main beam)\b/i;

function sideIn(zone: string, text: string): Place["side"] {
  const near = NEARSIDE.test(text);
  const off = OFFSIDE.test(text);
  if (near || off) return near && off ? "both" : near ? "nearside" : "offside";
  const plain = text.replace(DIRECTION, "");
  const left = /\bleft\b/i.test(plain);
  const right = /\bright\b/i.test(plain);
  if (left || right) return left && right ? "both" : left ? "nearside" : "offside";
  // The zone was worked out from the same words, so a direction must not come back through it.
  if (plain !== text) return null;
  if (zone.includes("left")) return "nearside";
  return zone.includes("right") ? "offside" : null;
}

function endIn(zone: string, text: string): End | null {
  const front = FRONT.test(text);
  const rear = REAR.test(text);
  if (front || rear) return front && rear ? null : front ? "front" : "rear";
  if (zone === "front_lights" && LAMP_AT_EITHER_END.test(text) && !HEADLAMP.test(text)) return null;
  if (zone.startsWith("front")) return "front";
  return zone.startsWith("rear") ? "rear" : null;
}

export function placeOf(zone: string, text: string): Place {
  return { side: sideIn(zone, text), end: endIn(zone, text) };
}

const list = (numbers: readonly string[]) =>
  `${numbers.length > 1 ? "items" : "item"} ${new Intl.ListFormat("en-GB").format(numbers)}`;

/** Says which details the MOT text leaves out, for parts a car has more than one of. */
export function placeNotes(
  items: readonly { zone: string; label: string; place: Place }[],
): string[] {
  const noSide: string[] = [];
  const bothSides: string[] = [];
  const noEnd: string[] = [];
  items.forEach(({ zone, label, place }, index) => {
    const number = String(index + 1);
    const atEachWheel = /brake|tyre|suspension|lights/.test(zone);
    const onEachSide = atEachWheel || zone === "mirrors" || /\bsills?\b/i.test(label);
    if (onEachSide && place.side === null) noSide.push(number);
    if (onEachSide && place.side === "both") bothSides.push(number);
    if (atEachWheel && place.end === null) noEnd.push(number);
  });
  const notes: string[] = [];
  if (noSide.length > 0) notes.push(`The MOT text does not give the side for ${list(noSide)}.`);
  if (bothSides.length > 0) notes.push(`The MOT text names both sides for ${list(bothSides)}.`);
  if (noEnd.length > 0) {
    notes.push(`The MOT text does not say front or rear for ${list(noEnd)}, or names both.`);
  }
  if (notes.length > 0) notes.push("Those pins are in the middle.");
  return notes;
}
