import { isInteriorMirror, placeOf } from "@/components/car3d/place";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";

// What each item on the latest MOT means, and what to ask the seller about it. Code writes every
// sentence. The meanings follow GOV.UK, "Getting an MOT: after the test".

export const MOT_RESULTS_GUIDE_URL = "https://www.gov.uk/getting-an-mot/after-the-test";

/**
 * The item without the MOT manual's rule number at the end, such as "(4.1.1 (a) (ii))". Buyers do not
 * need it. The MOT history still shows the record in full.
 */
export function withoutRuleNumber(text: string): string {
  return text.replace(/\s*\(\d+(?:\.\d+)+[a-z]?(?:\s*\([a-z]+\))*\)\s*\.?\s*$/i, "") || text;
}

export type FaultPart =
  | "brakes"
  | "tyres"
  | "suspension"
  | "lights"
  | "glass"
  | "mirrors"
  | "engine"
  | "exhaust"
  | "body"
  | "other";

export interface Fault {
  /** The same id as its pin on the car. */
  id: string;
  number: number;
  /** The record's words, without the rule number. */
  text: string;
  severity: string;
  /** The severity in plain case. */
  label: string;
  zone: string;
  part: FaultPart;
  completedDate: string;
  /** Which corner or side, in everyday words. Null when the tester does not say the side. */
  where: string | null;
  meaning: string;
  /** Earlier days on which a tester wrote the same words, newest first. */
  seenBefore: string[];
  /** Null when there is nothing left to ask. */
  question: string | null;
}

const FAILS =
  "This makes a car fail its MOT. You might not be allowed to drive it until it is fixed.";
const WATCH =
  "This does not make a car fail its MOT. It is something to watch, or to fix in the future.";

function explain(severity: string): { label: string; meaning: string } {
  switch (severity.toUpperCase()) {
    case "DANGEROUS":
      return {
        label: "Dangerous",
        meaning: "This makes a car fail its MOT. It must be repaired before anyone drives it.",
      };
    case "MAJOR":
      return { label: "Major", meaning: FAILS };
    case "FAIL":
      return { label: "Fail", meaning: FAILS };
    case "MINOR":
      return { label: "Minor", meaning: WATCH };
    case "ADVISORY":
      return { label: "Advisory", meaning: WATCH };
    case "PRS":
      return {
        label: "Fixed during the test",
        meaning: "The tester found this, and it was put right at the test station.",
      };
    default:
      return { label: "Not graded", meaning: "The record does not say how serious this is." };
  }
}

function partOf(zone: string): FaultPart {
  if (/brakes?$/.test(zone)) return "brakes";
  if (/tyres?$/.test(zone)) return "tyres";
  if (/suspension$/.test(zone)) return "suspension";
  if (/lights$/.test(zone)) return "lights";
  switch (zone) {
    case "windscreen":
    case "rear_glass":
      return "glass";
    case "mirrors":
      return "mirrors";
    case "engine_bay":
      return "engine";
    case "exhaust_emissions":
      return "exhaust";
    case "chassis_underbody":
      return "body";
    default:
      return "other";
  }
}

/** Names no part: the tester's words are above it, and a guessed part could be the wrong one. */
function questionFor(severity: string, date: string): string | null {
  const kind = severity.toUpperCase();
  if (kind === "PRS") return null;
  const since = `since ${formatDate(date)}`;
  return ["DANGEROUS", "MAJOR", "FAIL"].includes(kind)
    ? `Has this been put right ${since}, and has the car passed an MOT since? Can I see the bill?`
    : `Has this been checked or put right ${since}? Can I see the bill?`;
}

export const isFixedDuringTest = ({ severity }: Pick<Fault, "severity">) =>
  severity.toUpperCase() === "PRS";

/** Nearside is always the left of the car and offside the right, even on a left-hand-drive car. */
function whereOf(zone: string, text: string): string | null {
  if (isInteriorMirror(zone, text)) return null;
  const { side, end } = placeOf(zone, text);
  if (side !== "nearside" && side !== "offside") return null;
  const hand = side === "nearside" ? "left" : "right";
  // "Rear view mirror" is a name, not a place.
  const spot =
    end && zone !== "mirrors"
      ? `${end === "front" ? "Front" : "Rear"} ${hand}`
      : `The ${hand} side`;
  return `${spot}, as you sit in the car facing forwards.`;
}

const sameWords = (text: string) =>
  text.toLowerCase().replace(/\s+/g, " ").trim().replace(/\.$/, "");

/** Every item on the latest MOT, in the tester's order. */
export function latestFaults(motHistory: readonly MotTestRecord[]): Fault[] {
  const latest = motHistory.at(-1);
  if (!latest) return [];
  // A second test on the same day repeats the first one's items, so it is not an earlier record.
  const earlier = motHistory.filter(({ completedDate }) => completedDate !== latest.completedDate);

  return latest.defects.map(({ text, severity, zone }, index) => {
    const part = partOf(zone);
    const days = earlier
      .filter(({ defects }) => defects.some((old) => sameWords(old.text) === sameWords(text)))
      .map(({ completedDate }) => completedDate);
    return {
      id: `${latest.testNumber || latest.completedDate}-${index}`,
      number: index + 1,
      text: withoutRuleNumber(text),
      severity,
      ...explain(severity),
      zone,
      part,
      completedDate: latest.completedDate,
      where: whereOf(zone, text),
      seenBefore: [...new Set(days)].sort().reverse(),
      question: questionFor(severity, latest.completedDate),
    };
  });
}
