export const plainPlate = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();

// The three styles since 1963: "AB12 CDE", "A123 BCD" and "ABC 123D". Only the first is looked for
// inside a sentence, because the others can look like a fault code or a part number.
const CURRENT = /\b[a-z]{2}\d{2} ?[a-z]{3}\b/i;
const OLDER = /^(?:[a-z]\d{1,3} ?[a-z]{3}|[a-z]{3} ?\d{1,3}[a-z])$/i;

/** The number plate in what a person typed, and the question that is left without it. */
export function findPlate(text: string): { plate: string; question: string } | null {
  const typed = text.trim();
  const found = CURRENT.exec(typed)?.[0] ?? OLDER.exec(typed)?.[0];
  if (!found) return null;
  const rest = typed
    .replace(found, " ")
    .replace(/\b(?:check|please|car|my|the|this|look up)\b/gi, "");
  return { plate: plainPlate(found), question: /[a-z]{2}/i.test(rest) ? typed : "" };
}
