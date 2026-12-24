import type { MileageAndUlezReport } from "@/lib/vehicles/auditClient";

// What the ULEZ and mileage checks can honestly say, shared by every place the page shows them.

export type UlezDisplayStatus = "compliant" | "non_compliant" | "unknown";

export const ULEZ_SUMMARY_TEXT: Record<UlezDisplayStatus, string> = {
  compliant: "Compliant",
  non_compliant: "Non-compliant",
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
    case "Unknown":
      return "unknown";
    default:
      return report.ulezCompliant ? "compliant" : "unknown";
  }
}

export type MileageStatus = "flagged" | "no_drop" | "not_enough" | "not_checked";

export const MILEAGE_LABELS: Record<MileageStatus, string> = {
  flagged: "Clocking flagged",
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
