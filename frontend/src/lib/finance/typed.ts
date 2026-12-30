/**
 * Reads the figures of a finance agreement as people type them: "2,000", "£2,000" and "2 000". The answer is the exact
 * text of the number, never a floating point one, and the API reads it as a decimal. Text that can mean two amounts,
 * such as "295,50", is refused.
 */

/** One kind of mark between the thousands, and three digits after each. */
const WHOLE = String.raw`(?:[1-9]\d{0,2}([, \u00a0\u202f])\d{3}(?:\1\d{3})*|\d+)`;
const AMOUNT = new RegExp(String.raw`^£?\s*(${WHOLE.replaceAll("\\1", "\\2")}(?:\.\d{1,2})?)$`);
const COUNT = new RegExp(`^(${WHOLE.replaceAll("\\1", "\\2")})$`);
const PERCENT = /^(\d+(?:\.\d{1,2})?)\s*%?$/;
/** Longer than any amount that the API takes. */
const MOST_DIGITS = 14;

function read(pattern: RegExp, typed: string): string | null {
  const found = pattern.exec(typed.trim())?.[1];
  if (!found) return null;
  const exact = found.replace(/[^\d.]/g, "").replace(/^0+(?=\d)/, "");
  return exact.length > MOST_DIGITS ? null : exact;
}

export const readAmount = (typed: string) => read(AMOUNT, typed);
export const readCount = (typed: string) => read(COUNT, typed);
export const readPercent = (typed: string) => read(PERCENT, typed);

const pounds = (digits: number) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const WHOLE_POUNDS = pounds(0);
const WITH_PENCE = pounds(2);

/** "£295" and "£295.50". The API gives whole pence, which a double holds exactly at its limits. */
export function formatGbp(amount: number | string): string {
  const value = Number(amount);
  return (Number.isInteger(value) ? WHOLE_POUNDS : WITH_PENCE).format(value);
}
