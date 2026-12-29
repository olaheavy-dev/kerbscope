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
export const STEERING_WORDS = /\bsteering\b|\btrack ?rods?\b/i;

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
    [/\bt[yi]res?\b/i, "tyres"],
    [/\bwheels?\b/i, "wheels"],
  ],
  engine: [[/\bbatter(?:y|ies)\b/i, "battery"]],
  // No one place on the car, so there are only the words.
  other: [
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
  const named = NAMED_PARTS[part]?.find(([words]) => words.test(text));
  return named?.[1] ?? FAULT_PART_ICONS[part];
}
