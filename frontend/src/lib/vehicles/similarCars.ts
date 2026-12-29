import type { FailedPartName, SimilarCars, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { plainName } from "@/lib/vehicles/carName";
import { isBodyFault, SHAFT_WORDS, STEERING_WORDS } from "@/lib/vehicles/carParts";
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
  shafts: "Drive shafts",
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

/** "About 1 in 3 failed their MOT first time" */
export function failedHeadline(failed: number, tests: number): string {
  const value = share(failed, tests) / 100;
  if (value < 0.095) return "Fewer than 1 in 10 failed their MOT first time";
  if (value > 0.775) return "More than 3 in 4 failed their MOT first time";
  const gap = ([some, many]: readonly [number, number]) => Math.abs(some / many - value);
  const [some, many] = FRACTIONS.reduce((best, one) => (gap(one) < gap(best) ? one : best));
  return `About ${some} in ${many} failed their MOT first time`;
}

/** "Fiestas". A name that ends in a figure or an "s" gets no letter: "Yaris cars". */
function many(name: string): string {
  return /[a-z]$/i.test(name) && !/[sxz]$/i.test(name) ? `${name}s` : `${name} cars`;
}

/** Where the figures come from: how many tests, of which cars, and when. */
export function basedOn(similar: ReadySimilarCars): string {
  const { age, tests, year } = similar;
  const cars =
    age === 0
      ? `${many(modelName(similar))} less than 1 year old`
      : `${age} year old ${many(modelName(similar))}`;
  return `Based on ${tests.toLocaleString("en-GB")} full MOT tests of ${cars} in ${year}.`;
}

export function yearsOld(age: number): string {
  if (age === 0) return "less than 1 year old";
  return `${age} ${age === 1 ? "year" : "years"} old`;
}

/**
 * Our pins show where a fault is, and DVSA counts what kind it is, so the words go first: a track rod is pinned to the
 * suspension and counted as steering. A drive shaft is pinned there too.
 */
const TEXT_PARTS: ReadonlyArray<readonly [RegExp, FailedPartName]> = [
  [/\bseat ?belts?\b|\bair ?bags?\b|\bSRS\b/i, "belts"],
  [SHAFT_WORDS, "shafts"],
  [STEERING_WORDS, "steering"],
  [/\bengine\b.*\b(?:malfunction|MIL|management)\b|\boil leak/i, "leaks"],
];

/**
 * DVSA counts a weak body within 30cm of a seat belt or suspension mounting with that part, not with the body: its
 * inspection manual, 5.3.6 and 7.1.1.
 */
const NEAR_ANOTHER_PART = /\b30 ?cm\b|\bprescribed area\b/i;

/** Only a part that the words name. An item that we cannot place gets no label. */
function partOfFault({ part, text }: Fault): FailedPartName | null {
  if (isBodyFault({ part, text }) && !NEAR_ANOTHER_PART.test(text)) return "body";
  const named = TEXT_PARTS.find(([words]) => words.test(text))?.[1];
  if (named) return named;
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
      return null;
    default:
      return part;
  }
}

/**
 * The parts that this car's own last MOT names. A fail and a pass on one day are one visit, so the parts that were
 * repaired that day count too. None when a newer MOT is out that we could not read.
 */
export function partsOnLastMot(audit: VehicleAuditResponse): ReadonlySet<FailedPartName> {
  const latest = audit.motHistory.at(-1);
  if (!latest || hasUnreadNewerMot(audit)) return new Set();
  const defects = audit.motHistory
    .filter(({ completedDate }) => completedDate === latest.completedDate)
    .flatMap((test) => test.defects);
  return new Set(
    latestFaults([{ ...latest, defects }])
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
  // DVSA writes 0 for a mileage that was not read.
  if (!latest?.odometerAvailable || latest.odometerMiles === 0) {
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
    case "ModelNotKnown":
      return [
        "We do not know which model this car is",
        "The records do not name it, so we cannot find cars like it.",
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

/** "Ford Fiesta", and "Mazda 3" or "Mini" when the model's name already has the make in it. */
export function wholeName(make: string, similar: SimilarCars): string {
  const [maker, model] = [plainName(make), modelName(similar)];
  return model.toLowerCase().startsWith(maker.toLowerCase()) ? model : `${maker} ${model}`;
}

/**
 * A question about cars like this one, which needs no AI. It must name such cars, or ask what is common for "this
 * car". The assistant is the safe choice, so a question with anything else in it goes there: rights, a price, one
 * repair, or a mileage that went down.
 */
export function isSimilarQuestion(text: string): boolean {
  const isMore = [
    /\brights?\b|\breject\w*|\brefund\w*|\bmoney back\b|\breturn\w*|\bcompensat\w*|\bwarrant\w*|\bguarantee\w*|\bcan I\b/i,
    /\b(?:write|draft|letter|quote|dealer|seller|garage|finance)\b|\binsur\w*/i,
    /\b(?:cost|costs|price|prices|pay|worth|cheap\w*|expensive|tax|for sale|buy|sell)\b/i,
    /\b(?:fix\w*|repair\w*|safe|safely|mpg|per gallon|servic\w*|belts?|cambelt|chains?|clutch|gearbox|turbo)\b/i,
    /\bclock(?:ed|ing)\b|\b(?:go|goes|going|gone|went) (?:down|back)\b|\bdrop(?:s|ped)?\b/i,
  ];
  if (isMore.some((words) => words.test(text))) return false;
  if (/^\W*(?:(?:show|see|find)(?: me)? )?similar (?:cars|ones|vehicles)\W*$/i.test(text)) {
    return true;
  }
  const isLikeIt =
    /\b(?:similar|comparable)\s+(?:cars?|ones?|vans?|vehicles?|models?)\b|\b(?:cars?|ones?|vans?|vehicles?|models?|others)\s+(?:just\s+)?like\s+(?:this|it|that|mine|my|the|[a-z]*\d\w*)\b|\bthese\s+(?:cars|vans|models)\b|\b(?:this|its|the same)\s+(?:make|model|kind of car|type of car)\b/i;
  const isThisCar = /\b(?:this|the|my)\s+(?:car|van|vehicle|one)\b|\bit\b|\bits\b/i;
  const isFault =
    /\bfail(?:s|ed|ing|ures?)?\b|\bfaults?\b|\bproblems?\b|\bissues?\b|\bgo(?:es)? wrong\b|\bweak (?:spots?|points?)\b|\bbreak(?:s|ing)?(?: down)?\b/i;
  const isUsual = /\b(?:common|commonly|typical|typically|usual|usually|normally|known)\b/i;
  const isForAge =
    /\bfor (?:its|this|that) age\b|\bfor an? (?:car|van) (?:of )?(?:this|that|its) (?:age|old)\b|\bfor an? \w+[- ]years?[- ]old\b/i;
  if (/\b(?:mileage|miles)\b/i.test(text)) return isLikeIt.test(text) || isForAge.test(text);
  if (isLikeIt.test(text)) return isFault.test(text);
  return isUsual.test(text) && isFault.test(text) && isThisCar.test(text);
}
