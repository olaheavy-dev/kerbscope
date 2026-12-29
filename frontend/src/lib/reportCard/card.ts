import { type Coat, coatFor } from "@/components/car3d/paint";
import { placeNotes, placeOf } from "@/components/car3d/place";
import { motCheck, sourceNote, taxCheck } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  type AnswerTone,
  buyerAnswer,
  hasUnreadNewerMot,
  mileageProblem,
} from "@/lib/vehicles/buyerAnswer";
import { carName, sentenceCase } from "@/lib/vehicles/carName";
import {
  mileageGap,
  MILEAGE_GAP_SENTENCES,
  MOT_NOT_CHECKED_SENTENCE,
  motProblem,
  resolveMileageStatus,
  resolveUlezStatus,
  todayInUk,
  wasMotHistoryRead,
  yearlyMiles,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { PICTURE_CREDIT } from "@/lib/reportCard/credit";
import { HIDDEN_PIN_NOTE, layOutPins, partSpotFor } from "@/lib/vehicles/defectZones";
import {
  failsBeforePass,
  isFixedDuringTest,
  latestFaults,
  listDates,
  namedItem,
  severityLabel,
  withoutRuleNumber,
  worstFirst,
} from "@/lib/vehicles/faults";
import { firstMotWords } from "@/lib/vehicles/firstMot";
import { pictureWords } from "@/lib/vehicles/pictureWords";
import { plainPlate } from "@/lib/vehicles/plate";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { RECALL_LINES } from "@/lib/vehicles/recalls";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

// What the report card says. The short card in the chat and the saved picture read "short". The window and the PDF
// read the rest, which is the whole report. So a card and its file always agree.

export type CardStatus = "good" | "ask" | "cost" | "problem" | "unknown";

export const STATUS_WORDS: Record<CardStatus, string> = {
  good: "Good",
  ask: "Ask about this",
  cost: "Extra cost",
  problem: "Problem found",
  unknown: "Not known",
};

export interface CardItem {
  /** The number on the car. Items from an older test have none. */
  number: number | null;
  text: string;
  seenBefore: string | null;
}

/** One item on the short card. */
export interface ShortItem {
  /** The number on the car. An item from an older test has none. */
  number: number | null;
  name: string;
  /** Left out when every item on the list is an advisory. */
  grade: string | null;
  isSerious: boolean;
}

/** The worst first. "more" says how many are not on the card, and how serious they are. */
export interface ShortList {
  items: ShortItem[];
  more: string | null;
}

/** What the short card says about one check. */
export interface ShortFact {
  title: string;
  status: CardStatus;
  text: string;
  /** Whose record it is and its day. Null when there is no record. */
  source: string | null;
  list: ShortList | null;
}

export interface CardRow {
  title: string;
  status: CardStatus;
  text: string;
  items?: CardItem[];
  /** Mileage only: each reading, placed from 0 to 1 across and up. */
  readings?: { date: string; miles: string; x: number; y: number; isDrop: boolean }[];
  short: Omit<ShortFact, "title" | "status">;
}

/** Per cent of the picture: the part, and the pin that stands on it or near it. */
export interface CardPin {
  number: number;
  x: number;
  y: number;
  partX: number;
  partY: number;
  /** The car itself is in the way of the part. */
  hidden: boolean;
}

export interface ReportCard {
  checkedOn: string;
  name: string;
  details: string;
  plate: string;
  tone: AnswerTone;
  headline: string;
  /** The car in grey, where its paint is, and the colour. */
  picture: { src: string; width: number; height: number; paintArea: string; coat: Coat };
  /** Only for the saved picture and the PDF, which leave our site. Null when the picture needs none. */
  pictureCredit: string | null;
  pins: CardPin[];
  caption: string;
  rows: CardRow[];
  questions: string[];
  source: string;
  short: {
    /** What the headline asks about. Null when the headline is about something else. */
    list: ShortList | null;
    facts: ShortFact[];
    /** Only for the items that the short card lists. */
    pins: CardPin[];
    source: string;
  };
}

export const NOT_CHECKED_TEXT =
  "Money owed on the car, theft and write-offs. See and drive the car, and get a full history check, before you pay.";

const ILLUSTRATION = "The picture is an illustration, not this car.";

/** The same words after a bold start, on the short card. */
export const NOT_CHECKED_LEAD = "Not checked:";
export const NOT_CHECKED_REST = NOT_CHECKED_TEXT.replace(/^M/, "m");

/** More pins than this cover each other. The list still has every item. */
const MAX_PINS = 6;
/** More items than this make the short card too long to read in a message. It then says how many are missing. */
const MAX_ITEMS = 6;
const UNKNOWN = /^(?:unknown|)$/i;

/** Two readings can be days apart. The dot for a drop then goes on top, so it is never hidden. */
export const dropsLast = <T extends { isDrop: boolean }>(dots: readonly T[]): T[] => [
  ...dots.filter(({ isDrop }) => !isDrop),
  ...dots.filter(({ isDrop }) => isDrop),
];

const withStop = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);
const miles = (value: number) => value.toLocaleString("en-GB");

/**
 * The plate as a tester could type it: with any space or mark between the letters, or joined to a
 * word. A very short plate, such as "NO 1", is also part of normal words, so it counts only in capitals.
 */
function plateIn(registration: string): RegExp | null {
  const letters = plainPlate(registration);
  if (letters.length < 2) return null;
  return letters.length > 3
    ? new RegExp([...letters].join("[^a-z0-9]*"), "gi")
    : new RegExp(`(?<![A-Za-z0-9])${[...letters].join(" ?")}(?![A-Za-z0-9])`, "g");
}

/** What a tester types about a car can hold its plate, and the card promises to hide it. */
function withoutPlate(audit: VehicleAuditResponse): VehicleAuditResponse {
  const plate = plateIn(audit.vehicle.registrationNumber);
  if (!plate) return audit;
  return {
    ...audit,
    motHistory: audit.motHistory.map((test) => ({
      ...test,
      defects: test.defects.map((item) => ({
        ...item,
        text: item.text.replace(plate, "(number plate)"),
      })),
    })),
  };
}

/** Joins the sentences. A single one stands without its full stop, as a value beside its title. */
function phrase(...parts: (string | null | undefined | false)[]): string {
  const text = parts.filter(Boolean).join(" ");
  return /[.!?]\s/.test(text) ? text : text.replace(/\.$/, "");
}

const list = (parts: readonly string[]) => new Intl.ListFormat("en-GB").format(parts);

type Graded = { number?: number; name: string; severity: string; label: string };

/** No grades when every item is an advisory: the words beside the list then say "to watch". */
function shortList(found: readonly Graded[], keepsGrades = false): ShortList | null {
  if (found.length === 0) return null;
  const all = worstFirst(found);
  const hasGrades =
    keepsGrades || all.some(({ severity }) => severity.toUpperCase() !== "ADVISORY");
  const rest = all.slice(MAX_ITEMS);
  const grades = [...new Set(rest.map(({ label }) => label))].map(
    (grade) => `${rest.filter(({ label }) => label === grade).length} ${grade.toLowerCase()}`,
  );
  return {
    items: all.slice(0, MAX_ITEMS).map(({ number, name, severity, label }) => ({
      number: number ?? null,
      name,
      grade: hasGrades ? label : null,
      isSerious: severityTone(severity) === "danger",
    })),
    more:
      rest.length > 0
        ? `${rest.length} more ${rest.length === 1 ? "item is" : "items are"} not shown here: ${list(grades)}.`
        : null,
  };
}

/** The day the records came. The API gives the older of the two, so neither is newer than this says. */
function checkedDay({ provenance }: VehicleAuditResponse, today: string): string {
  const fetched = provenance.fetchedAtUtc ? new Date(provenance.fetchedAtUtc) : null;
  return formatDate(fetched && !Number.isNaN(fetched.getTime()) ? todayInUk(fetched) : today);
}

/**
 * Whose record a fact comes from. Only a record that is not live says so, as in AnswerCards.cs. When both are
 * sample data, the last line of the card says it for the whole card.
 */
function sourcesOf(audit: VehicleAuditResponse, today: string) {
  const { vehicleSource, motSource } = audit.provenance;
  const mark = (source: string, other: string) => {
    if (source === "live-production" || source === "live") return "";
    if (source === "mock") return other === "mock" ? "" : " (sample data)";
    return source === "live-uat" ? " (test data)" : " (source not known)";
  };
  const DVLA = `DVLA${mark(vehicleSource, motSource)}`;
  const DVSA = `DVSA${mark(motSource, vehicleSource)}`;
  const day = `checked on ${checkedDay(audit, today)}`;
  return {
    /** The day is the day that we read the record. */
    from: (hasDvla: boolean, hasDvsa: boolean) =>
      `${[hasDvla && DVLA, hasDvsa && DVSA].filter(Boolean).join(" and ")}, ${day}`,
    /** The day is the day of the test. */
    test: (completedDate: string) => `${DVSA} test, ${formatDate(completedDate)}`,
  };
}
type Sources = ReturnType<typeof sourcesOf>;

/** Which records the row about the MOT rests on. DVLA and DVSA can each give the last day. */
function motSourceOf(audit: VehicleAuditResponse, today: string, sources: Sources): string {
  const { vehicle, motHistory } = audit;
  const { title, until, first, lead } = motCheck(audit, today);
  const latest = motHistory.at(-1);
  if (
    lead ||
    failsBeforePass(motHistory) ||
    hasUnreadNewerMot(audit) ||
    title.includes("disagree")
  ) {
    return sources.from(true, true);
  }
  // The day that ran out is the later of the two, as in motProblem.
  const day =
    until ??
    (motProblem(audit, today)?.includes("ran out")
      ? [vehicle.motExpiryDate, latest?.expiryDate].filter(Boolean).sort().at(-1)
      : null);
  if (day && latest) {
    const isDvla = vehicle.motExpiryDate === day;
    const isDvsa = latest.expiryDate === day;
    return isDvsa && !isDvla
      ? sources.test(latest.completedDate)
      : sources.from(isDvla, isDvsa || !isDvla);
  }
  // With no test, the words also say what DVSA's record has.
  const saysNoTests = wasMotHistoryRead(audit) && !latest;
  return first?.isRecorded ? sources.from(false, true) : sources.from(true, saysNoTests);
}

function motRow(audit: VehicleAuditResponse, today: string, sources: Sources): CardRow {
  const { motHistory } = audit;
  const mot = motCheck(audit, today);
  const failed = failsBeforePass(motHistory);
  const until = mot.until ? formatDate(mot.until) : null;
  const wasRead = wasMotHistoryRead(audit);
  const isClear = mot.tone === "clear";

  const parts = [
    mot.lead
      ? `${mot.title}. ${mot.lead}${until ? `, until ${until}` : ""}.`
      : !until
        ? withStop(mot.first ? `First MOT due ${firstMotWords(mot.first)}` : mot.title)
        : motHistory.length === 0
          ? `DVLA says that it is valid until ${until}.`
          : `Valid until ${until}.`,
  ];
  if (failed) parts.push(failed.sentence);
  if (!wasRead) parts.push("We could not read its tests.");
  else if (motHistory.length === 0) parts.push("There are no MOT tests on record for this car.");
  if (hasUnreadNewerMot(audit)) parts.push("DVLA shows a newer MOT that we could not read.");

  const status: CardStatus =
    mot.tone === "warning"
      ? "problem"
      : hasUnreadNewerMot(audit) || motHistory.length === 0
        ? "unknown"
        : mot.tone === "attention" || (isClear && failed)
          ? "ask"
          : isClear
            ? "good"
            : "unknown";
  const short = {
    text: phrase(...parts),
    source: motSourceOf(audit, today, sources),
    list: null,
  };
  const passedAll =
    motHistory.length > 1 && motHistory.every(({ result }) => motResultTone(result) === "pass");
  if (status === "good" && passedAll) {
    parts.push(
      motHistory.length === 2
        ? "It passed both tests on record."
        : `It passed all ${motHistory.length} tests on record.`,
    );
  }
  return { title: "MOT validity", status, text: parts.join(" "), short };
}

function lastMotRow(audit: VehicleAuditResponse, sources: Sources): CardRow | null {
  const title = "Last MOT result";
  if (!wasMotHistoryRead(audit)) {
    const text = `${MOT_NOT_CHECKED_SENTENCE} It may list faults.`;
    return { title, status: "unknown", text, short: { text, source: null, list: null } };
  }
  const latest = audit.motHistory.at(-1);
  if (!latest) return null;

  const date = formatDate(latest.completedDate);
  const result = motResultTone(latest.result);
  const faults = latestFaults(audit.motHistory);
  const open = faults.filter((fault) => !isFixedDuringTest(fault));
  const tones = open.map(({ severity }) => severityTone(severity));
  const start =
    result === "pass"
      ? `It passed on ${date}.`
      : result === "fail"
        ? `It failed on ${date}.`
        : `The result of the test on ${date} is not recorded.`;
  const isWatched = tones.every((tone) => tone === "warning");
  const count = `${open.length} ${open.length === 1 ? "item" : "items"}`;
  const found =
    open.length === 0
      ? "The tester listed no faults that were still there."
      : isWatched
        ? `The tester noted ${count} to watch.`
        : `The tester recorded ${count}.`;

  const withWhat =
    faults.length === 0
      ? "no faults listed"
      : open.length === 0
        ? "no faults that were still there"
        : `${count} ${isWatched ? "to watch" : "recorded"}`;

  const notSeen = latest.defects.filter(({ note }) => note === "PartNotSeen");
  const fixed = faults.length - open.length;
  /** Not faults that are open, but a "Good" beside them must not hide them. */
  const aside = [
    fixed > 0 ? `${fixed} ${fixed === 1 ? "fault was" : "faults were"} fixed during the test.` : "",
    notSeen.length > 0
      ? `The tester could not see ${notSeen.length} ${notSeen.length === 1 ? "part" : "parts"}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const status: CardStatus =
    result === "fail" || tones.includes("danger")
      ? "problem"
      : result === "unknown" || (open.length === 0 && hasUnreadNewerMot(audit))
        ? "unknown"
        : open.length > 0
          ? "ask"
          : "good";
  return {
    title,
    status,
    text: `${start} ${faults.length === 0 ? "The tester listed no faults." : found}`,
    short: {
      text: phrase(
        `${result === "pass" ? "Passed" : result === "fail" ? "Failed" : "Result not recorded"}, with ${withWhat}.`,
        aside,
      ),
      source: sources.test(latest.completedDate),
      list: shortList(open),
    },
    items: [
      ...faults.map(({ number, text, label, seenBefore }) => ({
        number,
        text: `${withStop(text)} ${label}.`,
        seenBefore: seenBefore.length > 0 ? `This also came up on ${listDates(seenBefore)}.` : null,
      })),
      ...notSeen.map(({ text }) => ({
        number: null,
        text: `${withStop(withoutRuleNumber(text))} The tester could not see this part.`,
        seenBefore: null,
      })),
    ],
  };
}

function failedTestRow(audit: VehicleAuditResponse, sources: Sources): CardRow | null {
  const failed = failsBeforePass(audit.motHistory);
  if (!failed || failed.items.length === 0) return null;
  const notListed = `The MOT that it passed does not list ${failed.items.length === 1 ? "this" : "these"}.`;
  return {
    title: failed.tests === 1 ? "Failed test" : "Failed tests",
    status: "ask",
    text: `From ${listDates(failed.dates)}. ${notListed}`,
    short: {
      text: phrase(notListed),
      source:
        failed.dates.length === 1
          ? sources.test(failed.dates[0]!)
          : `${sources.test(failed.dates[0]!).replace(/ test, .*/, "")} tests, ${listDates(failed.dates)}`,
      // Nothing else in this row says how bad they were.
      list: shortList(failed.items.map(namedItem), true),
    },
    items: failed.items.map(({ text, severity }) => ({
      number: null,
      text: `${withStop(withoutRuleNumber(text))} ${severityLabel(severity)}.`,
      seenBefore: null,
    })),
  };
}

function mileageRow(audit: VehicleAuditResponse, sources: Sources): CardRow {
  const title = "Mileage";
  const points = audit.motHistory.filter((test) => test.odometerAvailable);
  const last = points.at(-1);
  const status = resolveMileageStatus(audit);
  const yearly = yearlyMiles(audit);

  const days = points.map(({ completedDate }) => Date.parse(completedDate));
  const values = points.map(({ odometerMiles }) => odometerMiles);
  const place = (value: number, all: number[]) =>
    (value - Math.min(...all)) / Math.max(1, Math.max(...all) - Math.min(...all));
  // Readings from one day have no line to draw.
  const readings =
    new Set(days).size >= 2
      ? points.map(({ completedDate, odometerMiles }, index) => ({
          date: formatDate(completedDate),
          miles: miles(odometerMiles),
          x: place(days[index]!, days),
          y: place(odometerMiles, values),
          isDrop: index > 0 && odometerMiles < values[index - 1]!,
        }))
      : undefined;

  const short = (text: string, source: string | null = sources.from(false, true)) => ({
    text: phrase(text),
    source,
    list: null,
  });
  switch (status) {
    case "flagged": {
      const text = mileageProblem(audit.verification);
      return { title, status: "problem", text, readings, short: short(text) };
    }
    case "not_checked": {
      const text = "It could not be checked, because the MOT history could not be read.";
      return { title, status: "unknown", text, short: short(text, null) };
    }
    case "not_enough": {
      const why = MILEAGE_GAP_SENTENCES[mileageGap(audit) ?? "too_few"];
      const none = "There are no mileage readings on record.";
      return {
        title,
        status: "unknown",
        text: last
          ? `${miles(last.odometerMiles)} miles on ${formatDate(last.completedDate)}. ${why}`
          : none,
        readings,
        short: last
          ? short(`${miles(last.odometerMiles)} miles. ${why}`, sources.test(last.completedDate))
          : short(none),
      };
    }
    default:
      return {
        title,
        status: "good",
        text: `${miles(last!.odometerMiles)} miles at the last reading.${yearly > 0 ? ` About ${miles(yearly)} miles a year, with no drop.` : " No drop found."}`,
        readings,
        short: short(
          `${miles(last!.odometerMiles)} miles, no drop found`,
          sources.test(last!.completedDate),
        ),
      };
  }
}

/** GOV.UK's rule in OtherChecks, in fewer words. */
const TAX_STAYS_SHORT = "Tax does not come with the car.";
const MEETS_ULEZ = "Meets the ULEZ standard.";

function costRows(
  audit: VehicleAuditResponse,
  today: string,
  sources: Sources,
): { tax: CardRow; ulez: CardRow } {
  const { vehicle, verification } = audit;
  const tax = taxCheck(vehicle, today);
  const isSorn = vehicle.taxStatus.toLowerCase() === "sorn";
  const taxRow: CardRow = {
    title: "Tax",
    status:
      tax.tone === "clear"
        ? "good"
        : tax.tone === "neutral"
          ? "unknown"
          : isSorn || tax.text
            ? "ask"
            : "cost",
    text: [withStop(tax.title), tax.text, tax.note].filter(Boolean).join(" "),
    short: {
      // A day that is still to come is in the whole report. One that has passed is a warning.
      text: phrase(
        withStop(tax.title),
        tax.tone === "clear" ? null : tax.text,
        tax.note && TAX_STAYS_SHORT,
      ),
      source: sources.from(true, false),
      list: null,
    },
  };

  const zone = "London's Ultra Low Emission Zone";
  const reason = verification.ulezReason;
  const ulezStatus = resolveUlezStatus(verification);
  const ulezRow = { title: "ULEZ", status: "unknown" as CardStatus, text: "" };
  switch (ulezStatus) {
    case "compliant":
      ulezRow.status = "good";
      ulezRow.text = `The car meets the standard for ${zone}.`;
      break;
    case "non_compliant":
      ulezRow.status = "cost";
      ulezRow.text = `It does not meet the standard for ${zone}, so you pay to drive it there.`;
      break;
    case "unknown":
      // An older API sends no status, and its reason can then say more than we know.
      ulezRow.text = `We do not know if it meets the standard for ${zone}.${verification.ulezStatus && reason ? ` ${reason}` : ""}`;
      break;
    default:
      ulezRow.text = reason || `We do not know if it meets the standard for ${zone}.`;
  }

  const shortUlez =
    ulezStatus === "compliant"
      ? MEETS_ULEZ
      : ulezStatus === "unknown"
        ? "We do not know if it meets the ULEZ standard. Check with TfL."
        : ulezRow.text;
  return {
    tax: taxRow,
    ulez: {
      ...ulezRow,
      short: {
        text: phrase(shortUlez),
        source: sources.from(true, false).replace("DVLA", "Worked out from DVLA's record"),
        list: null,
      },
    },
  };
}

/** Each check on its own. The report card and the page with two cars both use these. */
export function carRows(records: VehicleAuditResponse, today = todayInUk()) {
  const audit = withoutPlate(records);
  const sources = sourcesOf(audit, today);
  const plain = (
    title: string,
    status: CardStatus,
    text: string,
    source: string,
  ): CardRow | null => ({ title, status, text, short: { text: phrase(text), source, list: null } });
  return {
    mot: motRow(audit, today, sources),
    lastMot: lastMotRow(audit, sources),
    failed: failedTestRow(audit, sources),
    mileage: mileageRow(audit, sources),
    ...costRows(audit, today, sources),
    recall:
      audit.recall === "Outstanding"
        ? plain("Recall", "problem", RECALL_LINES["to-fix"], sources.from(false, true))
        : null,
    marked: audit.vehicle.markedForExport
      ? plain("Export", "ask", "DVLA has it marked for export.", sources.from(true, false))
      : null,
  };
}

export function reportCard(records: VehicleAuditResponse, today = todayInUk()): ReportCard {
  const audit = withoutPlate(records);
  const { vehicle } = audit;
  const { rule, tone, headline } = buyerAnswer(audit, today);
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const { src, width, height } = visual.image;
  const illustration = pictureWords(vehicle.colour, ILLUSTRATION);

  const points = PICTURE_POINTS[visual.modelKey ?? visual.archetype] ?? PICTURE_POINTS.Hatchback!;
  const faults = latestFaults(audit.motHistory);
  const place = (some: typeof faults) => {
    const placed = some.slice(0, MAX_PINS).flatMap(({ number, zone, text }) => {
      const part = partSpotFor(points, zone, text);
      return part ? [{ number, zone, text, part }] : [];
    });
    const spots = layOutPins(
      placed.map(({ part }) => part),
      height / width,
    );
    const pins = placed.map(({ number, part }, index): CardPin => ({
      number,
      ...spots[index]!,
      partX: part.x,
      partY: part.y,
      hidden: part.hidden,
    }));
    return { placed, pins };
  };
  const { placed, pins } = place(faults);
  const notes = placeNotes(
    placed.map(({ number, zone, text }) => ({
      number,
      zone,
      label: text,
      place: placeOf(zone, text),
    })),
    "Those pins are on the side, or at the end, that you can see best.",
  );

  if (placed.some(({ part }) => part.hidden)) notes.push(HIDDEN_PIN_NOTE);

  const { mot, lastMot, failed, mileage, tax, ulez, marked, recall } = carRows(records, today);
  // The MOT row tells of the fail, and "Good" beside them would sound wrong.
  const isAfterFail = lastMot?.status === "good" && failsBeforePass(audit.motHistory);
  const costs: CardRow[] =
    tax.status === "good" && ulez.status === "good"
      ? [
          {
            title: "Tax and ULEZ",
            status: "good",
            text: `${tax.text} ${ulez.text}`,
            short: {
              text: `Taxed. ${MEETS_ULEZ} ${TAX_STAYS_SHORT}`,
              source: `${tax.short.source} (ULEZ worked out)`,
              list: null,
            },
          },
        ]
      : [ulez, tax];
  const rows = [
    mot,
    isAfterFail ? null : lastMot,
    failed,
    recall,
    mileage,
    ...costs,
    marked,
  ].filter((row) => row !== null);
  const isProblem = ({ status }: CardRow) => status === "problem";
  const inOrder = [...rows.filter(isProblem), ...rows.filter((row) => !isProblem(row))];
  // The items stand under the headline that asks about them, or else beside the test that has them.
  const isAboutItems = rule === "items" || rule === "faults";
  const listed = new Set(lastMot?.short.list?.items.map(({ number }) => number));
  const shortPins = place(faults.filter(({ number }) => listed.has(number))).pins;
  // A saved card is read later, so it never says "today": the old date makes it write the day.
  const whose = sourceNote(audit, new Date(0));
  const limits =
    "Records can change after the date on this card. Contains public sector information licensed under the Open Government Licence v3.0.";

  return {
    checkedOn: checkedDay(audit, today),
    name: carName(vehicle),
    details: sentenceCase(
      [vehicle.fuelType, vehicle.colour].filter((word) => !UNKNOWN.test(word.trim())).join(", "),
    ),
    plate: vehicle.registrationNumber,
    tone,
    headline,
    picture: {
      src,
      width,
      height,
      paintArea: visual.paintArea.src,
      coat: coatFor(vehicle.colour, visual.archetype),
    },
    // The van is the one picture with nothing by vinish.dev in it.
    pictureCredit: visual.archetype === "Van" ? null : PICTURE_CREDIT,
    pins,
    caption: [illustration, ...notes].join(" "),
    rows: inOrder,
    questions: sellerQuestions(audit, today),
    source: `${whose} ${limits}`,
    short: {
      list: isAboutItems ? (lastMot?.short.list ?? null) : null,
      facts: inOrder.map((row) => ({
        title: row.title,
        status: row.status,
        ...row.short,
        list: isAboutItems && row === lastMot ? null : row.short.list,
      })),
      pins: shortPins,
      source: [
        whose,
        illustration,
        ...(shortPins.some(({ hidden }) => hidden) ? [HIDDEN_PIN_NOTE] : []),
        limits,
      ].join(" "),
    },
  };
}

/** The title of the PDF, which a reader shows above the page. */
export const cardFileTitle = ({ name }: Pick<ReportCard, "name">) =>
  `Kerbscope car report card: ${name}`;

/** Never has the number plate in it. */
export function cardFileName({ name }: Pick<ReportCard, "name">, type: "png" | "pdf"): string {
  const car = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "");
  return `report-card-${car}.${type}`;
}
