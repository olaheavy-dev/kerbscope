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
  resolveMileageStatus,
  resolveUlezStatus,
  todayInUk,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { layOutPins, partSpotFor } from "@/lib/vehicles/defectZones";
import {
  failsBeforePass,
  isFixedDuringTest,
  latestFaults,
  listDates,
  severityLabel,
  withoutRuleNumber,
} from "@/lib/vehicles/faults";
import { firstMotWords } from "@/lib/vehicles/firstMot";
import { plainPlate } from "@/lib/vehicles/plate";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { RECALL_LINES } from "@/lib/vehicles/recalls";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

// What the report card says. The page, the chat, the picture and the PDF all read this, so they always agree.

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

export interface CardRow {
  title: string;
  status: CardStatus;
  text: string;
  /** What a short copy of the row, with no items, must still say. */
  aside?: string;
  items?: CardItem[];
  /** Mileage only: each reading, placed from 0 to 1 across and up. */
  readings?: { date: string; miles: string; x: number; y: number; isDrop: boolean }[];
}

export interface ReportCard {
  checkedOn: string;
  name: string;
  details: string;
  plate: string;
  tone: AnswerTone;
  headline: string;
  picture: { src: string; width: number; height: number };
  /** Per cent of the picture: the part, and the pin that stands on it or near it. */
  pins: { number: number; x: number; y: number; partX: number; partY: number }[];
  caption: string;
  rows: CardRow[];
  questions: string[];
  source: string;
}

export const NOT_CHECKED_TEXT =
  "Money owed on the car, theft and write-offs. See and drive the car, and get a full history check, before you pay.";

/** More pins than this cover each other. The list still has every item. */
const MAX_PINS = 6;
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

function motRow(audit: VehicleAuditResponse, today: string): CardRow {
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
  const passedAll =
    motHistory.length > 1 && motHistory.every(({ result }) => motResultTone(result) === "pass");
  if (status === "good" && passedAll) {
    parts.push(
      motHistory.length === 2
        ? "It passed both tests on record."
        : `It passed all ${motHistory.length} tests on record.`,
    );
  }
  return { title: "MOT validity", status, text: parts.join(" ") };
}

function lastMotRow(audit: VehicleAuditResponse): CardRow | null {
  const title = "Last MOT result";
  if (!wasMotHistoryRead(audit)) {
    return { title, status: "unknown", text: `${MOT_NOT_CHECKED_SENTENCE} It may list faults.` };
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
  const count = `${open.length} ${open.length === 1 ? "item" : "items"}`;
  const found =
    open.length === 0
      ? "The tester listed no faults that were still there."
      : tones.every((tone) => tone === "warning")
        ? `The tester noted ${count} to watch.`
        : `The tester recorded ${count}.`;

  const notSeen = latest.defects.filter(({ note }) => note === "PartNotSeen");
  const fixed = faults.length - open.length;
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
    ...(aside ? { aside } : {}),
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

function failedTestRow(audit: VehicleAuditResponse): CardRow | null {
  const failed = failsBeforePass(audit.motHistory);
  if (!failed || failed.items.length === 0) return null;
  return {
    title: failed.tests === 1 ? "Failed test" : "Failed tests",
    status: "ask",
    text: `From ${listDates(failed.dates)}. The MOT that it passed does not list ${failed.items.length === 1 ? "this" : "these"}.`,
    items: failed.items.map(({ text, severity }) => ({
      number: null,
      text: `${withStop(withoutRuleNumber(text))} ${severityLabel(severity)}.`,
      seenBefore: null,
    })),
  };
}

function mileageRow(audit: VehicleAuditResponse): CardRow {
  const title = "Mileage";
  const points = audit.motHistory.filter((test) => test.odometerAvailable);
  const last = points.at(-1);
  const status = resolveMileageStatus(audit);
  const yearly = audit.verification.averageAnnualMiles;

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

  switch (status) {
    case "flagged":
      return { title, status: "problem", text: mileageProblem(audit.verification), readings };
    case "not_checked":
      return {
        title,
        status: "unknown",
        text: "It could not be checked, because the MOT history could not be read.",
      };
    case "not_enough":
      return {
        title,
        status: "unknown",
        text: last
          ? `${miles(last.odometerMiles)} miles on ${formatDate(last.completedDate)}. ${MILEAGE_GAP_SENTENCES[mileageGap(audit) ?? "too_few"]}`
          : "There are no mileage readings on record.",
        readings,
      };
    default:
      return {
        title,
        status: "good",
        text: `${miles(last!.odometerMiles)} miles at the last reading.${yearly > 0 ? ` About ${miles(yearly)} miles a year, with no drop.` : " No drop found."}`,
        readings,
      };
  }
}

function costRows(audit: VehicleAuditResponse, today: string): { tax: CardRow; ulez: CardRow } {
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
  };

  const zone = "London's Ultra Low Emission Zone";
  const reason = verification.ulezReason;
  const ulezRow: CardRow = { title: "ULEZ", status: "unknown", text: "" };
  switch (resolveUlezStatus(verification)) {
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

  return { tax: taxRow, ulez: ulezRow };
}

/** Each check on its own. The report card and the page with two cars both use these. */
export function carRows(records: VehicleAuditResponse, today = todayInUk()) {
  const audit = withoutPlate(records);
  return {
    mot: motRow(audit, today),
    lastMot: lastMotRow(audit),
    failed: failedTestRow(audit),
    mileage: mileageRow(audit),
    ...costRows(audit, today),
    recall:
      audit.recall === "Outstanding"
        ? ({ title: "Recall", status: "problem", text: RECALL_LINES["to-fix"] } as CardRow)
        : null,
    marked: audit.vehicle.markedForExport
      ? ({ title: "Export", status: "ask", text: "DVLA has it marked for export." } as CardRow)
      : null,
  };
}

export function reportCard(records: VehicleAuditResponse, today = todayInUk()): ReportCard {
  const audit = withoutPlate(records);
  const { vehicle, provenance } = audit;
  const { tone, headline } = buyerAnswer(audit, today);
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const { src, width, height } = visual.image;

  const points = PICTURE_POINTS[visual.modelKey ?? visual.archetype] ?? PICTURE_POINTS.Hatchback!;
  const placed = latestFaults(audit.motHistory)
    .slice(0, MAX_PINS)
    .flatMap(({ number, zone, text }) => {
      const part = partSpotFor("hero", points, zone, text);
      return part ? [{ number, zone, text, part }] : [];
    });
  const spots = layOutPins(
    placed.map(({ part }) => part),
    height / width,
  );
  const notes = placeNotes(
    placed.map(({ number, zone, text }) => ({
      number,
      zone,
      label: text,
      place: placeOf(zone, text),
    })),
    "Those pins are on the side, or at the end, that you can see best.",
  );

  const { mot, lastMot, failed, mileage, tax, ulez, marked, recall } = carRows(records, today);
  // The MOT row tells of the fail, and "Good" beside them would sound wrong.
  const isAfterFail = lastMot?.status === "good" && failsBeforePass(audit.motHistory);
  const costs: CardRow[] =
    tax.status === "good" && ulez.status === "good"
      ? [{ title: "Tax and ULEZ", status: "good", text: `${tax.text} ${ulez.text}` }]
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

  const fetched = provenance.fetchedAtUtc ? new Date(provenance.fetchedAtUtc) : null;
  const checked = fetched && !Number.isNaN(fetched.getTime()) ? todayInUk(fetched) : today;

  return {
    checkedOn: formatDate(checked),
    name: carName(vehicle),
    details: sentenceCase(
      [vehicle.fuelType, vehicle.colour].filter((word) => !UNKNOWN.test(word.trim())).join(", "),
    ),
    plate: vehicle.registrationNumber,
    tone,
    headline,
    picture: { src, width, height },
    pins: placed.map(({ number, part }, index) => ({
      number,
      ...spots[index]!,
      partX: part.x,
      partY: part.y,
    })),
    caption: ["An illustration, not this car.", ...notes].join(" "),
    rows: [...rows.filter(isProblem), ...rows.filter((row) => !isProblem(row))],
    questions: sellerQuestions(audit, today),
    // A saved card is read later, so it never says "today": the old date makes it write the day.
    source: `${sourceNote(audit, new Date(0))} Records can change after the date on this card. Contains public sector information licensed under the Open Government Licence v3.0.`,
  };
}

/** Never has the number plate in it. */
export function cardFileName({ name }: Pick<ReportCard, "name">, type: "png" | "pdf"): string {
  const car = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `report-card-${car}.${type}`;
}
