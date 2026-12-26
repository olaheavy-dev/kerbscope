import type { ModelRecalls, RecallStatus, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainName } from "@/lib/vehicles/carName";
import { wasMotHistoryRead } from "@/lib/vehicles/checks";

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
 * A question about recalls on a car, which needs no AI. "What is a recall?" and "I can't recall" are not.
 * A question about rights, money back or the MOT needs more than this card, so it goes to the assistant.
 */
export function isRecallQuestion(text: string): boolean {
  const isMeaning =
    /\bwhat(?:'s|’s| is| are| does)\s+(?:an?\s+)?(?:safety\s+|car\s+|vehicle\s+)*recalls?(?:\s+mean)?\s*\??\s*$/i;
  const isMemory =
    /\b(?:I|we|you|he|she|they|to|don['’]?t|do not|can['’]?t|cannot|couldn['’]?t|could not)\s+recall\b|\brecalled\s+(?:that|how|when|why)\b/i;
  const isMore = /\b(?:rights?|reject\w*|refund\w*|money back|letter|refus\w*|MOT)\b/i;
  if (isMeaning.test(text) || isMemory.test(text)) return false;
  if (isMore.test(text) && !/\brecall\s+letter\b/i.test(text)) return false;
  return /\brecall(?:s|ed)?\b/i.test(text);
}
