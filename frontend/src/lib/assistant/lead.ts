/** So many letters fit in a few lines of larger text on a phone. Our own choice. */
const SHORT = 160;
const LONGEST_LEAD = 200;

/** Short forms of three letters or more. One or two letters before a full stop are never the end for us. */
const SHORT_FORMS = new Set(
  (
    "approx etc incl excl vol para paras sec ref reg dept ltd inc plc max min est ext tel cont art arts " +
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
    count('"') % 2 === 0
  );
};

/** Where the first sentence ends for certain, or -1. */
function endOfFirst(text: string): number {
  if (isList(text)) return -1;
  for (const { index } of text.matchAll(/[.!?]/g)) {
    const next = text[index + 1];
    // Inside a word or a number, such as "s.75" or "£1.50".
    if (next && /[A-Za-z0-9]/.test(next)) continue;
    const before = text.slice(0, index);
    const [, gap = "", after = ""] = /^(\s+)(\S)/.exec(text.slice(index + 1)) ?? [];
    const last = /(?:[A-Za-z]{3,}|\d{2,})$/.exec(before)?.[0].toLowerCase();
    const isCertain =
      gap !== "" &&
      (gap.includes("\n") || /[A-Z]/.test(after)) &&
      last !== undefined &&
      !SHORT_FORMS.has(last) &&
      // After a colon there can be a list in words, or a name before the sentence.
      !/\n|:\s/.test(before) &&
      isWhole(before);
    return isCertain && index < LONGEST_LEAD ? index + 1 : -1;
  }
  return -1;
}

/**
 * The part of an answer to show in larger text: all of a short one, and the first sentence of a long one. When it is not
 * certain where that sentence ends, `lead` is empty and all of the answer is in `rest`. Only the space between the
 * two is left out.
 */
export function splitLead(text: string): { lead: string; rest: string } {
  if (text.length <= SHORT && !text.includes("\n") && !isList(text))
    return { lead: text, rest: "" };
  const end = endOfFirst(text);
  return end < 0
    ? { lead: "", rest: text }
    : { lead: text.slice(0, end), rest: text.slice(end).trimStart() };
}
