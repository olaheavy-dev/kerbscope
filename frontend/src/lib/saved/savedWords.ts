import { type AnswerPart, partsOf } from "@/lib/assistant/lead";
import { withPlainDates } from "@/lib/vehicles/dates";

/** How the API begins a fact from a car's records, in AnswerFacts.cs: "DVSA mileage check: ..." or "DVLA: ...". */
const RECORD = /^((?:DVLA|DVSA)\b[^:\n]{0,60}:) (.+)$/;

/**
 * The parts of a saved answer. The chat draws the facts of a car as a card, from data that a save does not keep. What
 * is saved is one line for each fact, so here each line is a part, with where it comes from before it.
 */
export function savedParts(answer: string): AnswerPart[] {
  return partsOf(answer)
    .flatMap((part) =>
      part.source || !/^DV[LS]A\b/m.test(part.text) ? [part] : linesOf(part.text),
    )
    .map(({ source, text }) => ({
      source: source && inWords(source),
      text: withPlainDates(text),
    }));
}

/** A source stands on a line of its own here, so it needs no colon, and "s.22" is written out. */
const inWords = (source: string) =>
  source
    .replace(/:$/, "")
    .replace(/ (s\.\d+(?:\(\d+\))*(?:(?:, | & )s\.\d+(?:\(\d+\))*)*)/, (_, short: string) => {
      const words = short.replaceAll("s.", "").replace(" & ", " and ");
      return `, ${/ /.test(words) ? "sections" : "section"} ${words}`;
    });

const linesOf = (text: string): AnswerPart[] =>
  text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const [, source, words] = RECORD.exec(line) ?? [];
      return source ? { source, text: words! } : { text: line };
    });
