import type { ModelRecalls, RecallStatus, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainName } from "@/lib/vehicles/carName";
import { wasMotHistoryRead } from "@/lib/vehicles/checks";
import { plainPlate, platesInASentence } from "@/lib/vehicles/plate";

// What we say about safety recalls. DVSA's answer is about this car. DVSA's list of recalls is only about its model.

/** GOV.UK's own page: "You can use the car registration number to check if it's been recalled". */
export const RECALL_CHECK_URL = "https://www.gov.uk/check-vehicle-recall";

export type CarRecall = "to-fix" | "none" | "not-said" | "not-read";

/** Only a plain "no" from DVSA is "none". An older API sends nothing, which is "not said". */
export function carRecall(
  audit: Pick<VehicleAuditResponse, "motHistory" | "motHistoryRead" | "verification"> & {
    recall?: RecallStatus | null;
  },
): CarRecall {
  if (audit.recall === "Outstanding") return "to-fix";
  if (audit.recall === "NoneOutstanding") return "none";
  return wasMotHistoryRead(audit) ? "not-said" : "not-read";
}

export const RECALL_HEADLINES: Record<CarRecall, string> = {
  "to-fix": "This car has a safety recall that still needs fixing",
  none: "DVSA's record shows no recall that still needs fixing",
  "not-said": "DVSA does not say if this car has a recall that still needs fixing",
  "not-read": "We could not read what DVSA says about recalls on this car",
};

/** One line for the car's result. */
export const RECALL_LINES: Record<CarRecall, string> = {
  "to-fix": "DVSA's record shows a safety recall that still needs fixing.",
  none: "DVSA's record shows no safety recall that still needs fixing.",
  "not-said": "DVSA does not say if it has a safety recall that still needs fixing.",
  "not-read": "We could not check for safety recalls.",
};

/** "a Golf", "an Astra", "an X5", "a 500". */
export function oneOf(model: string): string {
  const name = plainName(model);
  const isSpelledOut = /^[A-Z]{1,3}(?:[^A-Za-z]|$)/.test(name) && !/^UP\b/.test(name);
  const startsWithVowelSound = isSpelledOut ? /^[AEFHILMNORSX]/ : /^(?:[AEIOaeio]|8)/;
  return `${startsWithVowelSound.test(name) ? "an" : "a"} ${name}`;
}

/** What DVSA's list says about cars like this one. */
export function modelRecallsTitle(recalls: ModelRecalls | null | undefined): string {
  if (!recalls || recalls.status === "Unavailable") {
    return "We could not read DVSA's list of recalls just now";
  }
  if (recalls.status !== "Ready" || !recalls.model) {
    return "We could not match this car to a model in DVSA's list of recalls";
  }
  const count = recalls.items?.length ?? 0;
  const car = `${oneOf(recalls.model)} of this age`;
  if (count === 0) return `We could not match a recall in DVSA's list to ${car}`;
  return `${count} ${count === 1 ? "recall" : "recalls"} may apply to ${car}`;
}

/** Cuts at a word. The whole text stands in the large window. */
export function shortened(text: string, most = 320): string {
  if (text.length <= most) return text;
  return `${text
    .slice(0, most)
    .replace(/\s+\S*$/, "")
    .replace(/[\s.,;:]+$/, "")}...`;
}

/**
 * A question about recalls. "What is a recall?" and "I can't recall" are not.
 * A question about rights, money back or the MOT needs more than this card, so it goes to the assistant.
 */
export function isRecallQuestion(text: string): boolean {
  const isMeaning =
    /\bwhat(?:['’]s| is| are| does)\s+(?:an?\s+)?(?!the\b)(?:\w+\s+){0,2}recalls?(?:\s+mean)?\s*\??\s*$|\bhow (?:do|does)\b.*\brecalls?\s+work/i;
  const isAboutThisCar = /\bdoes\s+(?:this|the|my|it)\b|\bthe\s+(?:\w+\s+)?recalls?\s*\??\s*$/i;
  const isMemory =
    /\b(?:I|we|you|he|she|they|to|don['’]?t|do not|can['’]?t|cannot|couldn['’]?t|could not)\s+recall\b|\brecalled\s+(?:that|how|when|why)\b/i;
  // "Can I ask for the recall letter?" is about the recall. "Write a recall letter" is not.
  const isMore =
    /\brights\b|\breject\w*|\brefund\w*|\bmoney back\b|\brefus\w*|\bMOT\b|\b(?:write|draft)\b|(?<!\brecall\s)\bletter\b/i;
  if (/\bwhat does it mean\b/i.test(text)) return false;
  if (isMeaning.test(text) && !isAboutThisCar.test(text)) return false;
  if (isMemory.test(text) || isMore.test(text)) return false;
  return /\brecall(?:s|ed)?\b/i.test(text);
}

const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The words that a recall question about a car can be made of. Any other word, such as "washing", can change
 * what the question is about, so the assistant reads it first.
 */
const CAR_RECALL_WORDS = new Set(
  words(
    [
      // Question words and small words.
      "what which when why how who is are was were be been being has have had do does did can could will would",
      "should may might there here any some a an the this that these those it its my our your their i we you me",
      "us on in of for to from with about under at by or and if not no yes please hi hello still yet ever all",
      "much many more other again now just like s ve re",
      // What people ask about a recall.
      "recall recalls recalled safety outstanding open unfixed fixed fix done repair repairs repaired work",
      "cost costs free pay check checked checks ask asked get got getting need needs needed see show tell find",
      "found know list look letter notice manufacturer maker dealer issued known current against",
      // The car and its parts.
      "car cars vehicle vehicles motor model make reg registration plate number engine gearbox clutch brake",
      "brakes braking handbrake pedal steering wheel wheels tyre tyres suspension axle exhaust fuel tank pump",
      "battery charging cable cables wiring electrics electrical software computer airbag airbags air bag bags",
      "takata seat seats belt belts seatbelt seatbelts door doors window windows windscreen wiper wipers roof",
      "boot bonnet tailgate towbar mirror mirrors light lights headlight headlights lamp lamps horn heater",
      "cooling coolant radiator turbo timing chain oil leak fire lock locks key keys sensor abs hybrid",
      "electric petrol diesel driver passenger front rear left right side",
    ].join(" "),
  ),
);

/**
 * A recall question that our own code answers at once, with no AI: every word is one of ours, or is in the
 * open car's make, model or number plate.
 */
export function isQuickRecallQuestion(
  text: string,
  car?: { make: string; model: string; registrationNumber: string },
): boolean {
  if (!isRecallQuestion(text)) return false;
  let rest = text;
  const plate = car ? plainPlate(car.registrationNumber) : "";
  for (const found of platesInASentence(text).sort((a, b) => b.at - a.at)) {
    if (found.plain === plate) rest = `${rest.slice(0, found.at)} ${rest.slice(found.end)}`;
  }
  const names = car ? [car.make, car.model] : [];
  const ofThisCar = new Set([
    ...names.flatMap(words),
    // "CRV" for "CR-V".
    ...names.map((name) => words(name).join("")),
  ]);
  return words(rest).every((word) => CAR_RECALL_WORDS.has(word) || ofThisCar.has(word));
}
