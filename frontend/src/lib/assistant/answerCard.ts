import type { AgentRunResult } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";

// The facts of an answer about a car. The API writes every word (AnswerCards.cs), and the page draws them.

export interface AnswerLine {
  /** Which fact it is, for its icon. */
  id: string;
  /** "clear", "attention", "warning" or "neutral". Anything else counts as neutral. */
  tone: string;
  title: string | null;
  text: string | null;
  /** MOT items in the tester's own words. */
  items: { text: string; note: string | null }[];
}

export interface AnswerCard {
  /** What comes before the facts, such as that a draft letter is ready. */
  intro: string | null;
  car: {
    registrationNumber: string;
    yearOfManufacture: number | null;
    make: string;
    model: string;
  } | null;
  lines: AnswerLine[];
  sources: string | null;
}

/** "2017 Ford Fiesta Zetec, YP17 KRI". */
export const answerCar = (car: NonNullable<AnswerCard["car"]>) =>
  `${carName(car)}, ${car.registrationNumber}`;

/** The answer as one text, for a screen reader. */
export function spokenAnswer({ card, summary }: Pick<AgentRunResult, "card" | "summary">): string {
  if (!card) return summary;
  const lines = card.lines.flatMap(({ title, text, items }) => [
    title,
    ...items.flatMap((item) => [item.text, item.note]),
    text,
  ]);
  return [card.car && answerCar(card.car), card.intro, ...lines, card.sources]
    .filter((part): part is string => !!part)
    .map((part) => part.replace(/([^.?!])$/, "$1."))
    .join(" ");
}
