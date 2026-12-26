import type { CarPair } from "@/lib/compare/pair";
import { type CardItem, type CardStatus, carRows } from "@/lib/reportCard/card";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainName } from "@/lib/vehicles/carName";
import { todayInUk, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { failsBeforePass } from "@/lib/vehicles/faults";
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
      known(vehicle.fuelType)
        ? `${plainName(vehicle.fuelType.trim()).replace(/ \w/g, (letter) => letter.toLowerCase())}.`
        : "Fuel not known."
    }`,
  };
}

/** The report card leaves this row out for some cars. Beside another car it must say why. */
function lastMotCell(audit: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (row) return row;
  const latest = audit.motHistory.at(-1);
  if (!latest) return { status: "unknown", text: "There are no MOT tests on record for this car." };
  // It passed with nothing to watch, and the card tells of the failed test in its MOT row.
  return {
    status: "ask",
    text: `It passed on ${formatDate(latest.completedDate)}, after a failed test.`,
  };
}

/** What stands beside the other car's failed test. "None" must never hide what we could not read. */
function failedCell(audit: VehicleAuditResponse, row: CompareCell | null): CompareCell {
  if (row) return row;
  if (!wasMotHistoryRead(audit)) return { status: "unknown", text: "We could not read its tests." };
  const latest = audit.motHistory.at(-1);
  if (!latest) return { status: "unknown", text: "There are no MOT tests on record for this car." };
  if (failsBeforePass(audit.motHistory)) {
    return { status: "ask", text: "It failed too. Its last MOT still lists the same faults." };
  }
  const result = motResultTone(latest.result);
  if (result === "fail")
    return { status: "problem", text: "Its last MOT is a fail. See Last MOT." };
  if (result !== "pass")
    return { status: "unknown", text: "The result of its last MOT is not recorded." };
  return { status: null, text: "It did not fail a test just before its last MOT." };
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
      title: "Last MOT",
      cells: [lastMotCell(pair[0], one.lastMot), lastMotCell(pair[1], two.lastMot)],
    },
    ...(one.failed || two.failed
      ? [
          {
            title: "Failed test",
            cells: [failedCell(pair[0], one.failed), failedCell(pair[1], two.failed)] as [
              CompareCell,
              CompareCell,
            ],
          },
        ]
      : []),
    { title: "Mileage", cells: [one.mileage, two.mileage] },
    { title: "MOT", cells: [one.mot, two.mot] },
    ...(one.marked || two.marked
      ? [
          {
            title: "Export",
            cells: [one.marked ?? NOT_MARKED, two.marked ?? NOT_MARKED] as [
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

const NOT_MARKED: CompareCell = { status: null, text: "Not marked for export." };
