import type { CarPart } from "@/components/partDrawings";
import type { FailedPartName } from "@/lib/vehicles/auditClient";
import type { Fault, FaultPart } from "@/lib/vehicles/faults";

// Which picture stands beside a part. Every card and window asks here, so one part never has two pictures.

/** DVSA's own groups on the similar cars card. A group of several parts has the picture of its first one. */
export const FAILED_PART_ICONS: Record<FailedPartName, CarPart> = {
  lights: "lights",
  suspension: "suspension",
  tyres: "tyres",
  brakes: "brakes",
  view: "windscreen",
  leaks: "exhaust",
  shafts: "shafts",
  steering: "steering",
  body: "body",
  belts: "belts",
  wheels: "wheels",
};

const FAULT_PART_ICONS: Record<FaultPart, CarPart> = {
  brakes: "brakes",
  tyres: "tyres",
  suspension: "suspension",
  lights: "lights",
  glass: "windscreen",
  mirrors: "mirrors",
  engine: "engine",
  exhaust: "exhaust",
  body: "body",
  other: "other",
};

export const SHAFT_WORDS =
  /\bconstant velocity\b|\bCV\b|\b(?:drive|prop|propeller|half) ?shafts?\b/i;
/** It tells the anti-lock brakes how fast each wheel turns. */
const WHEEL_SENSOR = /\bwheel ?speed sensors?\b/i;
export const STEERING_WORDS = /\bsteering\b|\btrack ?rods?\b/i;

/** The places that a body fault can come from. A cracked door mirror is a mirror, whatever its first word is. */
const BODY_PLACES: ReadonlySet<FaultPart> = new Set([
  "body",
  "suspension",
  "tyres",
  "brakes",
  "other",
]);
const BODY_WORDS =
  /\b(?:load[\s-]bearing|structur(?:e|al)|sills?|chassis|floors?|floor ?pan|body(?:work)?|under ?body|sub-?frames?|cab|pillars?|bulkheads?|wings?|wheel ?arch(?:es)?|roof|panels?|doors?|bonnet|boot ?(?:lid|floor)|tailgate|bumpers?)\b/i;
const OTHER_PART_WORDS =
  /\b(?:(?:hand|foot)?brak(?:es?|ing)|brakepipes?|calipers?|callipers?|discs?|drums?|abs|servo|cylinders?|steering|track ?rods?|(?:seat)?belts?|airbags?|seats?|horn|lamps?|lights?|control|wheels?(?! ?arch)|t[yi]res?|springs?|shocks?|absorbers?|dampers?|struts?|suspension|(?:wish)?bones?|arms?|(?:anti-?)?roll ?bars?|(?:drop )?links?|linkages?|bush(?:es)?|joints?|cv|(?:drive|prop)?shafts?|gaiters?|batter(?:y|ies)|fuel|exhaust|engine|mirrors?|plates?|mats?)\b/i;
const DAMAGE_WORDS =
  /corro|\brust|\brot(?:ten|ted)?\b|\bhole|\bfractur|\bcrack|\bweak|\bstrength\b|\bstructur|\bmodif/i;
/** What stands on the other side of these is where the damage is, or what it can harm. */
const PLACE =
  /\b(?:to the extent|so|such|likely|within|near(?![\s-]?side)|next to|close to|attached to|insecure to|detached from|in the area of|fouling|affecting|at|by|under|beside|behind|below|above|around|adjacent)\b/i;

/**
 * Damage to the body itself. Testers and DVSA say what it is near or what it can harm: "Vehicle structure corroded to
 * the extent that steering or braking is likely to be adversely affected". So the first stretch that names a part
 * decides. In "Anti-roll bar insecure to chassis" that is the bar. In doubt, this says no.
 */
export function isBodyFault({ part, text }: Pick<Fault, "part" | "text">): boolean {
  if (!BODY_PLACES.has(part) || !DAMAGE_WORDS.test(text)) return false;
  for (const stretch of text.split(PLACE)) {
    if (OTHER_PART_WORDS.test(stretch)) return false;
    if (BODY_WORDS.test(stretch)) return true;
  }
  return false;
}

/**
 * An MOT item's part comes from its place on the car, and some places hold more than one part. There the tester's
 * words choose the picture. The first words that match count.
 */
const NAMED_PARTS: Partial<Record<FaultPart, readonly (readonly [RegExp, CarPart])[]>> = {
  suspension: [
    [SHAFT_WORDS, "shafts"],
    [STEERING_WORDS, "steering"],
  ],
  tyres: [
    [WHEEL_SENSOR, "brakes"],
    [/\bt[yi]res?\b/i, "tyres"],
    [/\bwheels?\b/i, "wheels"],
  ],
  engine: [[/\bbatter(?:y|ies)\b/i, "battery"]],
  // No one place on the car, so there are only the words.
  other: [
    [WHEEL_SENSOR, "brakes"],
    [/\bseat[\s-]?belts?\b/i, "belts"],
    [/\bhorns?\b|\baudible warning\b/i, "horn"],
    [SHAFT_WORDS, "shafts"],
    [STEERING_WORDS, "steering"],
    [/\b(?:hand|parking )?brak(?:es?|ing)\b|\babs\b|\banti[\s-]?lock\b/i, "brakes"],
    [/\bt[yi]res?\b|\btpms\b/i, "tyres"],
    [/\bfuel\b/i, "fuel"],
    [/\bbatter(?:y|ies)\b/i, "battery"],
    [
      /\b(?:doors?|bonnets?|bumpers?|tailgates?|boot ?lids?|bodywork|vehicle structure|wheel ?arch(?:es)?)\b/i,
      "body",
    ],
    [/\bwheels?\b/i, "wheels"],
  ],
};

/** The picture for one MOT item. */
export function carPartOf({ part, text }: Pick<Fault, "part" | "text">): CarPart {
  if (isBodyFault({ part, text })) return "body";
  const named = NAMED_PARTS[part]?.find(([words]) => words.test(text));
  return named?.[1] ?? FAULT_PART_ICONS[part];
}
