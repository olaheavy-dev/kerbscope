// Our short answer about a car, as the code that we save (#584). Not the sentence, so that a saved car always has
// today's words.
import type { components } from "@/lib/api/schema";
import {
  type AnswerAudit,
  type AnswerTone,
  buyerAnswer,
  HEADLINES,
  itemsHeadline,
  type Rule,
} from "@/lib/vehicles/buyerAnswer";

export type ShortAnswer = components["schemas"]["ShortAnswer"];

/** The API takes no more than this. */
const MOST_ITEMS = 999;

export function shortAnswerOf(audit: AnswerAudit, today?: string): ShortAnswer {
  const { rule, items } = buyerAnswer(audit, today);
  if (!rule) return { code: "clear" };
  return rule === "items" ? { code: rule, count: Math.min(items!, MOST_ITEMS) } : { code: rule };
}

/** Today's words for a saved code, or null for a code that this page does not know. */
export function shortAnswerWords(
  saved: ShortAnswer | null,
): { tone: AnswerTone; headline: string } | null {
  if (!saved) return null;
  const { code } = saved;
  if (code === "clear")
    return { tone: "clear", headline: "No current problems on its official records" };
  if (code === "items") {
    const count = Number(saved.count);
    return Number.isInteger(count) && count > 0
      ? { tone: "attention", headline: itemsHeadline(count) }
      : null;
  }
  return Object.hasOwn(HEADLINES, code) ? HEADLINES[code as Exclude<Rule, "items">] : null;
}
