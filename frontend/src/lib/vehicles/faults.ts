import { isInteriorMirror, placeOf } from "@/components/car3d/place";
import type { MotDefect, MotTestRecord } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { motResultTone } from "@/lib/vehicles/severity";
import { shortName } from "@/lib/vehicles/shortNames";

// What each item on the latest MOT means, and what to ask the seller about it. Code writes every
// sentence. The meanings follow GOV.UK, "Getting an MOT: after the test".

export const MOT_RESULTS_GUIDE_URL = "https://www.gov.uk/getting-an-mot/after-the-test";

/**
 * The item without the MOT manual's rule number at the end, such as "(4.1.1 (a) (ii))". Buyers do not
 * need it. The MOT history still shows the record in full. AnswerFacts.cs does the same for the AI
 * answers: change both together.
 */
export function withoutRuleNumber(text: string): string {
  const found = /\s*\((?:(\d+\.\d+)|\d+(?:\.\d+)+[a-ln-z]?(?:\s*\([a-z]+\))*)\)\s*\.?\s*$/i.exec(
    text,
  );
  // "Tread low (2.5)" is a measurement, not rule 2.5.
  if (!found || (found[1] && /\b(?:tread|depth|pressure|mm)\b/i.test(text))) return text;
  return text.slice(0, found.index) || text;
}

export const FAULT_PARTS = [
  "brakes",
  "tyres",
  "suspension",
  "lights",
  "glass",
  "mirrors",
  "engine",
  "exhaust",
  "body",
  "other",
] as const;
export type FaultPart = (typeof FAULT_PARTS)[number];

export interface Fault {
  /** The same id as its pin on the car. */
  id: string;
  number: number;
  /** The record's words, without the rule number. */
  text: string;
  /** A short name for a common item, or the record's words. */
  name: string;
  /** What the part is, when few people know it. */
  about: string | null;
  severity: string;
  /** The severity in plain case. */
  label: string;
  zone: string;
  part: FaultPart;
  completedDate: string;
  /** Which corner or side, in everyday words. Null when the tester does not say the side. */
  where: string | null;
  meaning: string;
  /** Earlier days on which a tester wrote the same words, newest first. */
  seenBefore: string[];
  /** Null when there is nothing left to ask. */
  question: string | null;
}

const FAILS =
  "This makes a car fail its MOT. You might not be allowed to drive it until it is fixed.";
const WATCH =
  "This does not make a car fail its MOT. It is something to watch, or to fix in the future.";

function explain(severity: string): { label: string; meaning: string } {
  switch (severity.toUpperCase()) {
    case "DANGEROUS":
      return {
        label: "Dangerous",
        meaning: "This makes a car fail its MOT. It must be repaired before anyone drives it.",
      };
    case "MAJOR":
      return { label: "Major", meaning: FAILS };
    case "FAIL":
      return { label: "Fail", meaning: FAILS };
    case "MINOR":
      return { label: "Minor", meaning: WATCH };
    case "ADVISORY":
      return { label: "Advisory", meaning: WATCH };
    case "PRS":
      return {
        label: "Fixed during the test",
        meaning: "The tester found this, and it was put right at the test station.",
      };
    default:
      return { label: "Not graded", meaning: "The record does not say how serious this is." };
  }
}

const SEVERITY_ORDER = ["DANGEROUS", "MAJOR", "FAIL", "MINOR", "ADVISORY"];

/** The most serious first. Items of one kind stay in the tester's order. */
export function worstFirst<T extends Pick<Fault, "severity">>(faults: readonly T[]): T[] {
  const rank = (fault: T) => {
    if (isFixedDuringTest(fault)) return SEVERITY_ORDER.length + 1;
    const place = SEVERITY_ORDER.indexOf(fault.severity.toUpperCase());
    return place === -1 ? SEVERITY_ORDER.length : place;
  };
  return [...faults].sort((a, b) => rank(a) - rank(b));
}

/** What to tell a buyer about one item, as a heading and a sentence for each point. */
export function faultDetails(fault: Fault): [title: string, text: string][] {
  const { meaning, where, seenBefore, question } = fault;
  return [
    ["What it means", meaning],
    ...(where ? [["Where it is", where] as [string, string]] : []),
    ...(seenBefore.length > 0
      ? [["Seen before", `Also recorded on ${listDates(seenBefore)}.`] as [string, string]]
      : []),
    ...(question ? [["Ask the seller", question] as [string, string]] : []),
  ];
}

/** For a place that shows the short name: the tester's own words come first. */
export function fullDetails(fault: Fault): [title: string, text: string][] {
  const [[title, meaning], ...others] = faultDetails(fault) as [
    [string, string],
    ...[string, string][],
  ];
  return [
    ...(fault.name === fault.text ? [] : [["The tester wrote", fault.text] as [string, string]]),
    [title, fault.about ? `${fault.about} ${meaning}` : meaning],
    ...others,
  ];
}

/**
 * What a card says about one item on the last MOT. Its short name stands above, and one sentence above the list
 * says what a minor fault or an advisory means (watchSentence), so neither stands here again.
 */
export function cardDetails(fault: Fault): [title: string, text: string][] {
  const { name, text, about, meaning, where } = fault;
  const means = [about, isWatched(fault) ? null : meaning].filter(Boolean).join(" ");
  return [
    ...(name === text ? [] : [["The tester wrote", text] as [string, string]]),
    ...(means ? [["What it means", means] as [string, string]] : []),
    ...(where && !/\b(?:left|right)\b/i.test(name)
      ? [["Where it is", where] as [string, string]]
      : []),
  ];
}

const isWatched = ({ severity }: Pick<Fault, "severity">) =>
  ["MINOR", "ADVISORY"].includes(severity.toUpperCase());

/** What the grades on a list that do not fail an MOT mean, or null when it has none. */
export function watchSentence(faults: readonly Pick<Fault, "severity">[]): string | null {
  const grades = new Set(faults.filter(isWatched).map(({ severity }) => severity.toUpperCase()));
  if (grades.size === 0) return null;
  return grades.size === 2
    ? "Minor faults and advisories do not make a car fail its MOT. They are something to watch, or to fix in the future."
    : `${grades.has("MINOR") ? "A minor fault" : "An advisory"} does not make a car fail its MOT. It is something to watch, or to fix in the future.`;
}

export const severityLabel = (severity: string) => explain(severity).label;

function partOf(zone: string): FaultPart {
  if (/brakes?$/.test(zone)) return "brakes";
  if (/tyres?$/.test(zone)) return "tyres";
  if (/suspension$/.test(zone)) return "suspension";
  if (/lights$/.test(zone)) return "lights";
  switch (zone) {
    case "windscreen":
    case "rear_glass":
      return "glass";
    case "mirrors":
      return "mirrors";
    case "engine_bay":
      return "engine";
    case "exhaust_emissions":
      return "exhaust";
    case "chassis_underbody":
      return "body";
    default:
      return "other";
  }
}

/** Names no part: the tester's words are above it, and a guessed part could be the wrong one. */
function questionFor(severity: string, date: string): string | null {
  const kind = severity.toUpperCase();
  if (kind === "PRS") return null;
  const since = `since ${formatDate(date)}`;
  return ["DANGEROUS", "MAJOR", "FAIL"].includes(kind)
    ? `Has this been put right ${since}, and has the car passed an MOT since? Can I see the bill?`
    : `Has this been checked or put right ${since}? Can I see the bill?`;
}

export const isFixedDuringTest = ({ severity }: Pick<Fault, "severity">) =>
  severity.toUpperCase() === "PRS";

/** Nearside is always the left of the car and offside the right, even on a left-hand-drive car. */
function whereOf(zone: string, text: string): string | null {
  if (isInteriorMirror(zone, text)) return null;
  const { side, end } = placeOf(zone, text);
  if (side !== "nearside" && side !== "offside") return null;
  const hand = side === "nearside" ? "left" : "right";
  // "Rear view mirror" is a name, not a place.
  const spot =
    end && zone !== "mirrors"
      ? `${end === "front" ? "Front" : "Rear"} ${hand}`
      : `The ${hand} side`;
  return `${spot}, as you sit in the car facing forwards.`;
}

const sameWords = (text: string) =>
  withoutRuleNumber(text).toLowerCase().replace(/\s+/g, " ").trim().replace(/\.$/, "");

/** A note from the tester, such as "under trays fitted", is on the record but is not a fault. */
export const isFault = ({ note }: Pick<MotDefect, "note">) => !note;

type ItemWords = Pick<MotDefect, "severity" | "text" | "note">;

export interface FailsBeforePass<T> {
  sentence: string;
  /** The days of the failed tests, oldest first. */
  dates: string[];
  /** How many tests it failed. Two can be on one day. */
  tests: number;
  /** The car failed and passed on one day, and on no other day in between. */
  isSameDay: boolean;
  /** What the failed tests list and the later pass does not. The record does not say why. */
  items: (T & { completedDate: string })[];
}

const listOf = new Intl.ListFormat("en-GB");
export const listDates = (dates: readonly string[]) => listOf.format(dates.map(formatDate));

/**
 * When the latest test is a pass, every fail since the last pass on an earlier day. There is no limit
 * in days: each fail has its date, and the reader can judge it. AnswerFacts.cs does the same for the
 * AI answers: change both together.
 */
export function failsBeforePass<T extends ItemWords>(
  motHistory: ReadonlyArray<{ completedDate: string; result: string; defects: readonly T[] }>,
): FailsBeforePass<T> | null {
  const latest = motHistory.at(-1);
  if (!latest || motResultTone(latest.result) !== "pass") return null;
  const lastPass = motHistory.findLastIndex(
    ({ completedDate, result }) =>
      completedDate !== latest.completedDate && motResultTone(result) === "pass",
  );
  const failed = motHistory
    .slice(lastPass + 1)
    .filter(({ result }) => motResultTone(result) === "fail");
  if (failed.length === 0) return null;

  const listed = new Set(latest.defects.map(({ text }) => sameWords(text)));
  const items: (T & { completedDate: string })[] = [];
  for (const { completedDate, defects } of [...failed].reverse()) {
    for (const item of defects) {
      if (!isFault(item) || isFixedDuringTest(item) || listed.has(sameWords(item.text))) continue;
      listed.add(sameWords(item.text));
      items.push({ ...item, completedDate });
    }
  }
  const dates = [...new Set(failed.map(({ completedDate }) => completedDate))];
  const passedOn = formatDate(latest.completedDate);
  const isSameDay = dates.length === 1 && dates[0] === latest.completedDate;
  return {
    sentence: isSameDay
      ? `It failed its MOT on ${passedOn}, then passed a retest that day.`
      : `It failed its MOT on ${listDates(dates)}, then passed on ${passedOn}.`,
    dates,
    tests: failed.length,
    isSameDay,
    items,
  };
}

/** One item from any test, with the names and the words that a card shows. */
export function namedItem({ text, severity, zone }: Pick<MotDefect, "text" | "severity" | "zone">) {
  const words = withoutRuleNumber(text);
  const short = shortName(words);
  return {
    text: words,
    name: short?.name ?? words,
    about: short?.about ?? null,
    severity,
    ...explain(severity),
    zone,
    part: partOf(zone),
  };
}

/** Every fault on the latest MOT, in the tester's order. */
export function latestFaults(motHistory: readonly MotTestRecord[]): Fault[] {
  const latest = motHistory.at(-1);
  if (!latest) return [];
  // A second test on the same day repeats the first one's items, so it is not an earlier record.
  const earlier = motHistory.filter(({ completedDate }) => completedDate !== latest.completedDate);

  return latest.defects.filter(isFault).map((defect, index) => {
    const { text, severity, zone } = defect;
    const days = earlier
      .filter(({ defects }) => defects.some((old) => sameWords(old.text) === sameWords(text)))
      .map(({ completedDate }) => completedDate);
    return {
      ...namedItem(defect),
      id: `${latest.testNumber || latest.completedDate}-${index}`,
      number: index + 1,
      completedDate: latest.completedDate,
      where: whereOf(zone, text),
      seenBefore: [...new Set(days)].sort().reverse(),
      question: questionFor(severity, latest.completedDate),
    };
  });
}
