import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate, formatMonth } from "@/lib/vehicles/dates";

export interface FirstMot {
  /** "15 June 2028" from DVSA, or "June 2028" when we worked it out. */
  when: string;
  isRecorded: boolean;
  /** The day has passed. For a month that we worked out: it has begun, so the day may have passed. */
  isPast: boolean;
}

/**
 * The latest first MOT is at four years, for a car in Northern Ireland, and a taxi there needs one from
 * its first use: https://www.nidirect.gov.uk/articles/mot-scheme. The fifth year is our own margin.
 * FirstMotDate.cs has the same rule for the API: change both together.
 */
const MOST_YEARS = 5;

/**
 * A car used on roads anywhere before it was registered here is due from three years after the last day of
 * the year it was made: https://www.legislation.gov.uk/ukpga/1988/52/section/47 (2)(b) and (8).
 */
const YEARS_AFTER_MADE = 3;

const inMonth = (year: number, month: string) => `${String(year).padStart(4, "0")}-${month}`;
const addYears = (month: string, years: number) =>
  inMonth(Number(month.slice(0, 4)) + years, month.slice(5, 7));

/**
 * An impossible date counts as missing. Whole months count, because DVLA gives no day. With no month to use,
 * the date can go back to the year the car was made, or to the same number of years before today.
 */
function canBeTrue(date: string, month: string | null, made: number | null, today: string) {
  const thisMonth = today.slice(0, 7);
  const registered = month && month <= thisMonth ? month : null;
  const year = made && made >= 1900 && made <= Number(today.slice(0, 4)) ? made : null;

  let earliest = registered ?? addYears(thisMonth, -MOST_YEARS);
  if (year) {
    const usedAbroadFirst = inMonth(year + YEARS_AFTER_MADE, "12");
    if (!registered) earliest = inMonth(year, "01");
    else if (usedAbroadFirst < registered) earliest = usedAbroadFirst;
  }
  const due = date.slice(0, 7);
  return due >= earliest && due <= addYears(registered ?? thisMonth, MOST_YEARS);
}

/**
 * GOV.UK gives "the third anniversary of its registration" for Great Britain:
 * https://www.gov.uk/getting-an-mot/when-to-get-an-mot
 * Use that estimate only for cars without a date from DVSA. Other vehicles and Northern Ireland
 * have different rules. DVLA gives the registration month and no record says where a car is kept.
 */
export function firstMot(audit: VehicleAuditResponse, today: string): FirstMot | null {
  const { typeApproval, monthOfFirstRegistration, motExpiryDate, yearOfManufacture } =
    audit.vehicle;
  const isUntested = wasMotHistoryRead(audit) && audit.motHistory.length === 0 && !motExpiryDate;
  if (!isUntested) return null;

  const registered = /^((?!0000)\d{4})-(0[1-9]|1[0-2])$/.exec(monthOfFirstRegistration ?? "");

  // DVSA can supply the day directly, even for a vehicle outside the estimate's rules.
  const recorded = audit.motTestDueDate;
  if (typeof recorded === "string" && /^\d{4}-\d{2}-\d{2}$/.test(recorded)) {
    const day = formatDate(recorded);
    if (
      day !== recorded &&
      canBeTrue(recorded, registered?.[0] ?? null, yearOfManufacture, today)
    ) {
      return { when: day, isRecorded: true, isPast: recorded < today };
    }
  }

  if (!registered || typeApproval?.trim().toUpperCase() !== "M1") return null;

  const due = `${Number(registered[1]) + 3}-${registered[2]}`;
  if (due < today.slice(0, 7)) return null;
  return { when: formatMonth(due), isRecorded: false, isPast: due === today.slice(0, 7) };
}

/** The date in a few words, with the limit of an estimate. */
export const firstMotWords = ({ when, isRecorded }: FirstMot) =>
  isRecorded ? `on ${when}` : `in ${when} in England, Scotland and Wales`;
