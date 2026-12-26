import type { FailedPartName, SimilarCars, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { plainName } from "@/lib/vehicles/carName";
import { resolveMileageStatus } from "@/lib/vehicles/checks";
import { type Fault, latestFaults } from "@/lib/vehicles/faults";

// What we say about cars like this one. The API sends whole counts from DVSA's open MOT results, and every
// percentage and sentence comes from here, so two places can never show two figures.

export const OPEN_DATA_URL = "https://open.data.dvsa.gov.uk/mot-anonymised/index.html";
export const OPEN_LICENCE_URL =
  "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";

/** A comparison with every figure in it. */
export type ReadySimilarCars = { [Key in keyof SimilarCars]-?: NonNullable<SimilarCars[Key]> };

export function readySimilarCars(similar: SimilarCars | null | undefined): ReadySimilarCars | null {
  return similar?.status === "Ready" ? (similar as ReadySimilarCars) : null;
}

export const PART_NAMES: Record<FailedPartName, string> = {
  lights: "Lights and electrics",
  suspension: "Suspension",
  tyres: "Tyres",
  brakes: "Brakes",
  view: "Windscreen, wipers and mirrors",
  leaks: "Exhaust, emissions and leaks",
  steering: "Steering",
  body: "Body and structure",
  belts: "Seat belts and airbags",
  wheels: "Road wheels",
};

export const share = (count: number, tests: number) => (tests > 0 ? (count / tests) * 100 : 0);

/** "34%". A part that failed now and then must not read as never. */
export function percent(count: number, tests: number): string {
  const value = share(count, tests);
  return value > 0 && value < 0.5 ? "Under 1%" : `${Math.round(value)}%`;
}

const FRACTIONS = [
  ...[10, 9, 8, 7, 6, 5, 4, 3].map((many) => [1, many] as const),
  [2, 5],
  [1, 2],
  [3, 5],
  [2, 3],
  [3, 4],
] as const;

/** "About 1 in 3 failed at first" */
export function failedHeadline(failed: number, tests: number): string {
  const value = share(failed, tests) / 100;
  if (value < 0.095) return "Fewer than 1 in 10 failed at first";
  if (value > 0.775) return "More than 3 in 4 failed at first";
  const gap = ([some, many]: readonly [number, number]) => Math.abs(some / many - value);
  const [some, many] = FRACTIONS.reduce((best, one) => (gap(one) < gap(best) ? one : best));
  return `About ${some} in ${many} failed at first`;
}

export function yearsOld(age: number): string {
  if (age === 0) return "less than 1 year old";
  return `${age} ${age === 1 ? "year" : "years"} old`;
}

const TEXT_PARTS: ReadonlyArray<readonly [RegExp, FailedPartName]> = [
  [/\bsteering\b|\btrack rod\b/i, "steering"],
  [/\bseat ?belts?\b|\bair ?bags?\b|\bSRS\b/i, "belts"],
];

/** Only a part that the words name. An item that we cannot place gets no label. */
function partOfFault({ part, text }: Fault): FailedPartName | null {
  switch (part) {
    case "glass":
    case "mirrors":
      return "view";
    case "exhaust":
      return "leaks";
    case "tyres":
      // Our tyre pins also hold wheel items, which DVSA counts apart.
      return /\btyres?\b/i.test(text) ? "tyres" : null;
    case "engine":
    case "other":
      return TEXT_PARTS.find(([words]) => words.test(text))?.[1] ?? null;
    default:
      return part;
  }
}

/** The parts that this car's own last MOT names. None when a newer MOT is out that we could not read. */
export function partsOnLastMot(audit: VehicleAuditResponse): ReadonlySet<FailedPartName> {
  if (hasUnreadNewerMot(audit)) return new Set();
  return new Set(
    latestFaults(audit.motHistory)
      .map(partOfFault)
      .filter((part) => part !== null),
  );
}

export interface MileageForAge {
  heading: string;
  sentence: string;
  low: number;
  high: number;
  /** This car's reading at its last MOT. Null when it cannot be compared. */
  own: number | null;
}

const thousands = (miles: number) => Math.round(miles / 1000) * 1000;
const inWords = (miles: number) => miles.toLocaleString("en-GB");

export function mileageForAge(
  audit: VehicleAuditResponse,
  { milesLow, milesHigh }: ReadySimilarCars,
): MileageForAge {
  const [low, high] = [thousands(milesLow), thousands(milesHigh)];
  const latest = audit.motHistory.at(-1);
  const half = `Half of these cars had between ${inWords(low)} and ${inWords(high)} miles.`;
  if (resolveMileageStatus(audit) === "flagged") {
    return {
      heading: "Mileage of these cars",
      sentence: `${half} We do not compare this car, because its own readings go down.`,
      low,
      high,
      own: null,
    };
  }
  if (!latest?.odometerAvailable) {
    return {
      heading: "Mileage of these cars",
      sentence: `${half} This car's last MOT has no mileage that we can read.`,
      low,
      high,
      own: null,
    };
  }
  const own = latest.odometerMiles;
  if (own > high) {
    return {
      heading: "Mileage: high for its age",
      sentence: `About 3 in 4 of these cars had fewer than ${inWords(high)} miles.`,
      low,
      high,
      own,
    };
  }
  if (own < low) {
    return {
      heading: "Mileage: low for its age",
      sentence: `About 3 in 4 of these cars had more than ${inWords(low)} miles.`,
      low,
      high,
      own,
    };
  }
  return { heading: "Mileage: normal for its age", sentence: half, low, high, own };
}

/** What the card says when there is nothing to compare: a heading, and why. */
export function whyNoComparison(similar: SimilarCars | null | undefined): [string, string] {
  switch (similar?.status) {
    case "NoMot":
      return [
        "This car has no MOT on record yet",
        "We compare a car with others that were as old as it was at its last MOT, so we need one first.",
      ];
    case "AgeNotKnown":
      return [
        "We do not know how old this car is",
        "The records do not give the day it was first used, so we cannot find cars of the same age.",
      ];
    case "TooFewTests":
      return [
        "We found too few cars like this one",
        "We need at least 500 full MOT tests of the same make, model and age. With fewer, the figures could mislead you.",
      ];
    case "NotRead":
      return [
        "We could not read this car's MOT history",
        "We need its last MOT to find cars of the same age. Try again in a few minutes.",
      ];
    default:
      return [
        "We cannot compare this car just now",
        "We could not read the figures for similar cars. Try again in a few minutes.",
      ];
  }
}

/** "Fiesta", or "car" when no model is known. */
export const modelName = (similar: SimilarCars) =>
  similar.model ? plainName(similar.model) : "car";

/**
 * A question about cars like this one, which needs no AI. It must name such cars, or ask what is common for "this
 * car". A question about a price, or about somebody's rights, needs more than this card.
 */
export function isSimilarQuestion(text: string): boolean {
  const isMore =
    /\brights\b|\breject\w*|\brefund\w*|\bmoney back\b|\b(?:write|draft|letter)\b|\bquote\b|\b(?:cost|costs|price|prices|pay|worth|cheap\w*|expensive|insur\w*|tax|for sale|buy|sell)\b/i;
  if (isMore.test(text)) return false;
  if (/^\W*(?:(?:show|see|find)(?: me)? )?similar (?:cars|ones|vehicles)\W*$/i.test(text)) {
    return true;
  }
  const isLikeIt =
    /\b(?:similar|comparable)\s+(?:cars?|ones?|vans?|vehicles?|models?)\b|\b(?:cars?|ones?|vans?|vehicles?|models?|others)\s+(?:just\s+)?like\s+(?:this|it|that|mine|my|the|[a-z]*\d\w*)\b|\bthese\s+(?:cars|vans|models)\b|\b(?:this|its|the same)\s+(?:make|model|kind of car|type of car)\b/i;
  const isThisCar = /\b(?:this|the|my)\s+(?:car|van|vehicle|one)\b|\bit\b|\bits\b/i;
  const isFault =
    /\bfail(?:s|ed|ing|ures?)?\b|\bfaults?\b|\bproblems?\b|\bissues?\b|\bgo(?:es)? wrong\b|\bweak (?:spots?|points?)\b|\bbreak(?:s|ing)?(?: down)?\b/i;
  const isUsual = /\b(?:common|commonly|typical|typically|usual|usually|normally|often|known)\b/i;
  const isMileage = /\b(?:mileage|miles)\b/i;
  if (isLikeIt.test(text)) return isFault.test(text) || isMileage.test(text);
  if (isMileage.test(text)) {
    return (
      /\bfor (?:its|the|this|a car (?:of )?(?:its|this)|a car this) ?(?:age|old|year)?\b/i.test(
        text,
      ) && /\b(?:normal|high|low|average|usual|typical|ok|okay|right|much|many)\b/i.test(text)
    );
  }
  return isUsual.test(text) && isFault.test(text) && isThisCar.test(text);
}
