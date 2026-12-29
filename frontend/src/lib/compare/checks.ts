import type { CarPair } from "@/lib/compare/pair";
import { type CardItem, type CardStatus, carRows } from "@/lib/reportCard/card";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { plainName, sentenceCase } from "@/lib/vehicles/carName";
import { todayInUk, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { failsBeforePass } from "@/lib/vehicles/faults";
import { carRecall, RECALL_LINES } from "@/lib/vehicles/recalls";
import { motResultTone } from "@/lib/vehicles/severity";

// The page with two cars says the same about each car as its report card does, from the same rules.

export interface CompareCell {
  /** Null for a plain fact, such as the car's age, that is not good or bad. */
  status: CardStatus | null;
  text: string;
  items?: CardItem[];
}

export type CompareRow = { title: string } & (
  | { cells: [CompareCell, CompareCell]; both?: undefined }
  /** One line for both cars, when the check says the same. */
  | { both: CompareCell; cells?: undefined }
);

const UNKNOWN = /^(?:unknown|)$/i;
const known = (word: string) => !UNKNOWN.test(word.trim());

/** "Fiesta Zetec", or the plate when the model is not known or both cars have the same one. */
export function shortNames(pair: CarPair): [string, string] {
  const [first, second] = pair.map(({ vehicle }) =>
    known(vehicle.model) ? plainName(vehicle.model.trim()) : vehicle.registrationNumber,
  ) as [string, string];
  return first.toLowerCase() === second.toLowerCase()
    ? [pair[0].vehicle.registrationNumber, pair[1].vehicle.registrationNumber]
    : [first, second];
}

function ageAndFuel({ vehicle }: VehicleAuditResponse): CompareCell {
  const year = vehicle.yearOfManufacture;
  return {
    status: null,
    text: `${year ? `Made in ${year}` : "Year not known"}. ${
      known(vehicle.fuelType) ? `${sentenceCase(vehicle.fuelType.trim())}.` : "Fuel not known."
    }`,
  };
}

const NO_TESTS: CompareCell = {
  status: "unknown",
  text: "There are no MOT tests on record for this car.",
};

function lastMotCell(audit: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (!row) return NO_TESTS;
  const failed = failsBeforePass(audit.motHistory);
  if (!failed || row.status !== "good") return row;
  // "Good" beside a failed test would sound wrong.
  const tests = failed.tests === 1 ? "a test" : `${failed.tests} tests`;
  return { ...row, status: "ask", text: `${row.text} It failed ${tests} before that.` };
}

/** What stands beside the other car's failed test. It never says "did not fail" when we do not know. */
function failedCell(audit: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (row) return row;
  if (!wasMotHistoryRead(audit)) return { status: "unknown", text: "We could not read its tests." };
  const { motHistory } = audit;
  const latest = motHistory.at(-1);
  if (!latest) return NO_TESTS;
  if (hasUnreadNewerMot(audit)) {
    return { status: "unknown", text: "DVLA shows a newer MOT that we could not read." };
  }
  if (motResultTone(latest.result) === "fail") {
    return { status: "problem", text: "Its last MOT is a fail. See “Last MOT result”." };
  }
  if (failsBeforePass(motHistory)) {
    return {
      status: "ask",
      text: "It failed too. The record lists no other faults from that test.",
    };
  }
  const passBefore = motHistory.findLastIndex(
    ({ completedDate, result }) =>
      completedDate !== latest.completedDate && motResultTone(result) === "pass",
  );
  if (motHistory.slice(passBefore + 1).some(({ result }) => motResultTone(result) === "unknown")) {
    return { status: "unknown", text: "The result of one of its last tests is not recorded." };
  }
  return { status: null, text: "It did not fail a test just before its last MOT." };
}

function recallCell(audit: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (row) return row;
  const state = carRecall(audit);
  return { status: state === "none" ? "good" : "unknown", text: RECALL_LINES[state] };
}

function exportCell({ vehicle }: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (row) return row;
  return vehicle.markedForExport === false
    ? { status: null, text: "Not marked for export." }
    : { status: "unknown", text: "DVLA does not say if it is marked for export." };
}

const RANK: Record<CardStatus, number> = { problem: 0, ask: 1, cost: 1, unknown: 2, good: 3 };
const rankOf = (row: CompareRow) =>
  Math.min(...(row.cells ?? [row.both]).map(({ status }) => (status ? RANK[status] : 3)));

/** The same checks in the same order for both cars, with the most serious first. */
export function compareChecks(pair: CarPair, today = todayInUk()): CompareRow[] {
  const [one, two] = [carRows(pair[0], today), carRows(pair[1], today)];
  const bothAre = (key: "tax" | "ulez", status: CardStatus) =>
    one[key].status === status && two[key].status === status;
  const zone = "London's Ultra Low Emission Zone";

  const rows: CompareRow[] = [
    {
      title: "Last MOT result",
      cells: [lastMotCell(pair[0], one.lastMot), lastMotCell(pair[1], two.lastMot)],
    },
    ...(one.failed || two.failed
      ? [
          {
            title: [one, two].some(({ failed }) => failed?.title === "Failed tests")
              ? "Failed tests"
              : "Failed test",
            cells: [failedCell(pair[0], one.failed), failedCell(pair[1], two.failed)] as [
              CompareCell,
              CompareCell,
            ],
          },
        ]
      : []),
    ...(one.recall || two.recall
      ? [
          {
            title: "Recall",
            cells: [recallCell(pair[0], one.recall), recallCell(pair[1], two.recall)] as [
              CompareCell,
              CompareCell,
            ],
          },
        ]
      : []),
    { title: "Mileage", cells: [one.mileage, two.mileage] },
    { title: "MOT validity", cells: [one.mot, two.mot] },
    ...(one.marked || two.marked
      ? [
          {
            title: "Export",
            cells: [exportCell(pair[0], one.marked), exportCell(pair[1], two.marked)] as [
              CompareCell,
              CompareCell,
            ],
          },
        ]
      : []),
    { title: "Age and fuel", cells: [ageAndFuel(pair[0]), ageAndFuel(pair[1])] },
    bothAre("tax", "good")
      ? {
          title: "Tax",
          both: {
            status: "good",
            text: "Both are taxed. The tax does not come with either car, so you must tax the one you buy before you drive it.",
          },
        }
      : { title: "Tax", cells: [one.tax, two.tax] },
    bothAre("ulez", "good")
      ? { title: "ULEZ", both: { status: "good", text: `Both meet the standard for ${zone}.` } }
      : bothAre("ulez", "cost")
        ? {
            title: "ULEZ",
            both: {
              status: "cost",
              text: `Neither meets the standard for ${zone}, so you pay to drive either one there.`,
            },
          }
        : { title: "ULEZ", cells: [one.ulez, two.ulez] },
  ];
  return rows.sort((a, b) => rankOf(a) - rankOf(b));
}
