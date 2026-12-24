const LONG_DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2017-03" as "March 2017". */
export function formatMonth(month: string): string {
  const day = formatDate(`${month}-01`);
  return day.startsWith("1 ") ? day.slice(2) : month;
}

/** "2026-03-14" as "14 March 2026". Text that is not a real date comes back unchanged. */
export function formatDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  const isReal = !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return isReal ? LONG_DATE.format(date) : iso;
}

/** Rewrites each date inside a sentence from the API. */
export function withPlainDates(text: string): string {
  return text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, formatDate);
}
