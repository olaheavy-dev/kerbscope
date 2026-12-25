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

const UK_CLOCK = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Europe/London",
});
const UK_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" });

/** "today, 9:15am", "yesterday, 3:40pm" or "24 December 2026, 3:40pm", in UK time. */
export function formatWhen(utc: string, now = new Date()): string | null {
  const when = new Date(utc);
  if (Number.isNaN(when.getTime())) return null;
  const day = UK_DAY.format(when);
  const today = UK_DAY.format(now);
  const daysAgo = (Date.parse(today) - Date.parse(day)) / 86_400_000;
  const name = daysAgo === 0 ? "today" : daysAgo === 1 ? "yesterday" : formatDate(day);
  return `${name}, ${UK_CLOCK.format(when).replace(/\s/g, "").toLowerCase()}`;
}
