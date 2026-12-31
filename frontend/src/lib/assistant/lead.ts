import type { AgentRunResult, GuidePassage } from "@/lib/vehicles/auditClient";

/** So many letters fit in a few lines of larger text on a phone. Our own choice. */
const SHORT = 160;
const LONGEST_LEAD = 200;
/** A sentence of the law or of the MOT manual can be longer: this many letters are about eight lines on a phone. */
const LONGEST_FROM_SOURCE = 260;

/**
 * The source that the API writes before the rights window, in AnswerFacts.cs: "Consumer Rights Act 2015 s.22: ...".
 * lead.test.ts reads that file, so a new form there fails.
 */
const SOURCE = /^Consumer Rights Act 2015 s\.[^:\n]*: /;

/** Short forms of three letters or more. One or two letters before a full stop are never the end for us, unless they are a word that is no short form. */
const SHORT_FORMS = new Set(
  (
    "prof messrs mrs assoc fig figs exc misc hrs mins secs approx etc incl excl vol para paras sec ref reg dept ltd inc plc max min est ext tel cont art arts " +
    "jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun"
  ).split(" "),
);

const isList = (text: string) => /^\s*(?:[-*•]|\d+[.)])\s/.test(text);

/** Each bracket or quotation mark that opens has closed too. */
const isWhole = (text: string) => {
  const count = (mark: string) => text.split(mark).length - 1;
  return (
    count("(") === count(")") &&
    count("[") === count("]") &&
    count("“") === count("”") &&
    count('"') % 2 === 0 &&
    // An apostrophe looks like a mark that closes, so only one that opens and has no partner counts.
    count("‘") <= count("’") &&
    (text.match(/(?<![\p{L}\d])'(?=\S)/gu)?.length ?? 0) <=
      (text.match(/(?<=\S)'(?![\p{L}\d])/gu)?.length ?? 0)
  );
};

/** Where the first sentence ends for certain, or -1. */
function endOfFirst(text: string, isFromSource: boolean): number {
  if (isList(text)) return -1;
  for (const { index } of text.matchAll(/[.!?]/g)) {
    const next = text[index + 1];
    // Inside a word or a number, such as "s.75" or "£1.50".
    if (next && /[A-Za-z0-9]/.test(next)) continue;
    const before = text.slice(0, index);
    const [, gap = "", after = ""] = /^(\s+)(\S)/.exec(text.slice(index + 1)) ?? [];
    // After "(s.3)" the full stop is not a part of "3".
    const isAfterBracket = before.endsWith(")");
    const last = (
      isAfterBracket ? /[A-Za-z\d]+(?=\)+$)/ : /(?:[A-Za-z]{3,}|\b(?:it|us|me|up)|\d{2,})$/
    )
      .exec(before)?.[0]
      .toLowerCase();
    const isCertain =
      gap !== "" &&
      (gap.includes("\n") || /[A-Z]/.test(after)) &&
      last !== undefined &&
      !SHORT_FORMS.has(last) &&
      !before.includes("\n") &&
      // After a colon there can be a list in words, or a name before the sentence. Our own sources have neither.
      (isFromSource || !/:\s/.test(before)) &&
      isWhole(before);
    return isCertain && index < (isFromSource ? LONGEST_FROM_SOURCE : LONGEST_LEAD)
      ? index + 1
      : -1;
  }
  return -1;
}

/**
 * The part of an answer to show in larger text: all of a short one, and the first sentence of a long one. When it is not
 * certain where that sentence ends, `lead` is empty and all of the answer is in `rest`. Only the space between the
 * two is left out.
 */
export function splitLead(text: string, isFromSource = false): { lead: string; rest: string } {
  if (text.length <= SHORT && !text.includes("\n") && !isList(text))
    return { lead: text, rest: "" };
  const end = endOfFirst(text, isFromSource);
  return end < 0
    ? { lead: "", rest: text }
    : { lead: text.slice(0, end), rest: text.slice(end).trimStart() };
}

/** A part of an answer: where it comes from, when the API says so, and its words. */
export interface AnswerPart {
  source?: string;
  text: string;
}

/**
 * An answer in words. The API writes its checked facts first, one on each line, and then one line for each passage of
 * our sources, which it also sends apart in `guides`.
 */
export function partsOf({ summary, guides = [] }: Pick<AgentRunResult, "summary" | "guides">): {
  parts: AnswerPart[];
  guides: GuidePassage[];
} {
  const first = guides[0]?.citation;
  const at = first ? summary.indexOf(`${first.sectionRef} (${first.title})`) : -1;
  // Words that the page cannot tell apart stay together, so that none are lost.
  const facts = at < 0 ? summary : summary.slice(0, at).trimEnd();
  const parts: AnswerPart[] = [];
  for (const line of facts ? facts.split("\n") : []) {
    const source = SOURCE.exec(line)?.[0];
    const last = parts.at(-1);
    if (source) parts.push({ source: source.trimEnd(), text: line.slice(source.length) });
    else if (last) last.text += `\n${line}`;
    else parts.push({ text: line });
  }
  return { parts, guides: at < 0 ? [] : guides };
}
