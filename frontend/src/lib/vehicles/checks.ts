import type { MileageAndUlezReport, MotDefect } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { motResultTone } from "@/lib/vehicles/severity";

// What the ULEZ and mileage checks can honestly say, shared by every place the page shows them.

/** The "probably" states are estimates from the car's age, so they never look like a checked result. */
export type UlezDisplayStatus =
  "compliant" | "non_compliant" | "probably_compliant" | "probably_non_compliant" | "unknown";

export const TFL_CHECKER_URL = "https://tfl.gov.uk/modes/driving/check-your-vehicle/";

export const ULEZ_SUMMARY_TEXT: Record<UlezDisplayStatus, string> = {
  compliant: "Compliant",
  non_compliant: "Non-compliant",
  probably_compliant: "Probably compliant",
  probably_non_compliant: "Probably not compliant",
  unknown: "Unknown",
};

/** A report without a status never counts as a failure: only the API can say a car fails. */
export function resolveUlezStatus(
  report: Pick<MileageAndUlezReport, "ulezStatus" | "ulezCompliant">,
): UlezDisplayStatus {
  switch (report.ulezStatus) {
    case "Compliant":
      return "compliant";
    case "NotCompliant":
      return "non_compliant";
    case "ProbablyCompliant":
      return "probably_compliant";
    case "ProbablyNotCompliant":
      return "probably_non_compliant";
    case "Unknown":
      return "unknown";
    default:
      return report.ulezCompliant ? "compliant" : "unknown";
  }
}

export type MileageStatus = "flagged" | "no_drop" | "not_enough" | "not_checked";

export const MILEAGE_LABELS: Record<MileageStatus, string> = {
  flagged: "The mileage went down",
  no_drop: "No mileage drop found",
  not_enough: "Not enough mileage readings",
  not_checked: "Mileage could not be checked",
};

export const MILEAGE_NOT_CHECKED_SENTENCE =
  "Mileage could not be checked because no MOT history was available.";

export const MOT_NOT_CHECKED_SENTENCE = "MOT history could not be checked.";

interface CheckedAudit {
  motHistory: ReadonlyArray<{ odometerAvailable: boolean }>;
  motHistoryRead?: boolean;
  verification: { clockingDetected: boolean };
}

/** An empty history counts as read only when the API says so. */
export function wasMotHistoryRead(audit: CheckedAudit): boolean {
  return audit.motHistoryRead ?? audit.motHistory.length > 0;
}

export function resolveMileageStatus(audit: CheckedAudit): MileageStatus {
  if (audit.verification.clockingDetected) return "flagged";
  if (!wasMotHistoryRead(audit)) return "not_checked";
  return audit.motHistory.filter((test) => test.odometerAvailable).length >= 2
    ? "no_drop"
    : "not_enough";
}

export interface DatedAudit extends CheckedAudit {
  vehicle: {
    motStatus: string;
    taxStatus: string;
    motExpiryDate?: string | null;
    taxDueDate?: string | null;
  };
  /** Oldest first, as the API sends it. */
  motHistory: ReadonlyArray<{
    completedDate: string;
    result: string;
    odometerAvailable: boolean;
    expiryDate?: string | null;
    defects: ReadonlyArray<Pick<MotDefect, "severity" | "text" | "note">>;
  }>;
}

/** Today in the UK as YYYY-MM-DD, so it compares with the dates DVLA and DVSA send. */
export function todayInUk(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
}

export function saysNotValid(motStatus: string): boolean {
  const status = motStatus.toLowerCase();
  return status.includes("not valid") || status.includes("expired");
}

/** The latest DVSA test, when it is a pass that has not run out. */
export function currentPass(audit: DatedAudit, today: string) {
  const latest = audit.motHistory.at(-1);
  return latest?.expiryDate && latest.expiryDate >= today && motResultTone(latest.result) === "pass"
    ? latest
    : null;
}

/**
 * Why the MOT is not valid, or null. DVLA and DVSA answers are cached apart for a day, so either can
 * be behind: "Valid" can outlive its expiry date, and "Not valid" can outlive a renewal.
 */
export function motProblem(audit: DatedAudit, today = todayInUk()): string | null {
  if (currentPass(audit, today)) return null;
  if (saysNotValid(audit.vehicle.motStatus)) return "The MOT is not valid.";
  const expiry = [audit.vehicle.motExpiryDate, audit.motHistory.at(-1)?.expiryDate]
    .filter((date) => date != null)
    .sort()
    .at(-1);
  return expiry && expiry < today ? `The MOT ran out on ${formatDate(expiry)}.` : null;
}

/**
 * The last day of the MOT, or null when no record gives one that is still to come. DVLA and DVSA
 * answers are kept apart, so either date can be the old one.
 */
export function motValidUntil(audit: DatedAudit, today = todayInUk()): string | null {
  const pass = currentPass(audit, today);
  const dvla =
    audit.vehicle.motStatus.toLowerCase() === "valid" ? audit.vehicle.motExpiryDate : null;
  return (
    [dvla, pass?.expiryDate]
      .filter((date) => date != null && date >= today)
      .sort()
      .at(-1) ?? null
  );
}
