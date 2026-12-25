const POUNDS = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** Reads an amount as people type it, such as "£1,234.50". Null when it is not one. */
export function parseMoney(text: string): number | null {
  const match = /^(-?)\s*£?\s*(-?)((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)$/.exec(text.trim());
  if (!match) return null;
  const [, before, after, digits = ""] = match;
  if (before && after) return null;
  const amount = Number(digits.replaceAll(",", ""));
  return before || after ? -amount : amount;
}

export function formatMoney(amount: number): string {
  return POUNDS.format(amount);
}
