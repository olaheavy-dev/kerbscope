import type { MileageAndUlezReport } from "@/lib/vehicles/auditClient";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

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

/** "warning" is a problem, "attention" is worth a look, "neutral" means something was not checked. */
export type SummaryTone = "clear" | "attention" | "warning" | "neutral";

interface SummaryAudit extends CheckedAudit {
  vehicle: { motStatus: string; taxStatus: string };
  /** Oldest first, as the API sends it. */
  motHistory: ReadonlyArray<{
    completedDate: string;
    result: string;
    odometerAvailable: boolean;
    defects: ReadonlyArray<{ severity: string }>;
  }>;
  verification: Pick<MileageAndUlezReport, "ulezStatus" | "ulezCompliant" | "clockingDetected">;
}

/** The colour of the summary shield. Green needs every check to have run and found nothing. */
export function resolveCheckSummary(audit: SummaryAudit): {
  tone: SummaryTone;
  reasons: string[];
} {
  const reasons: string[] = [];
  const tones = new Set<SummaryTone>();
  const report = (tone: SummaryTone, reason?: string) => {
    tones.add(tone);
    if (reason) reasons.push(reason);
  };

  const mileage = resolveMileageStatus(audit);
  if (mileage !== "no_drop") report(mileage === "flagged" ? "warning" : "neutral");
  const ulez = resolveUlezStatus(audit.verification);
  if (ulez !== "compliant") report(ulez === "non_compliant" ? "warning" : "neutral");

  const mot = audit.vehicle.motStatus.toLowerCase();
  if (mot.includes("not valid") || mot.includes("expired")) {
    report("warning", "The MOT is not valid.");
  } else if (mot !== "valid") {
    report("neutral");
  }

  const tax = audit.vehicle.taxStatus.toLowerCase();
  if (tax === "sorn") {
    report("attention", "The car is declared off the road (SORN).");
  } else if (tax === "untaxed" || tax.startsWith("not taxed")) {
    report("warning", "The car is not taxed.");
  } else if (tax !== "taxed") {
    report("neutral");
  }

  const latest = audit.motHistory.at(-1);
  if (latest) {
    const result = motResultTone(latest.result);
    if (result === "fail") {
      report("warning", `The latest MOT (${latest.completedDate}) was a fail.`);
    } else if (result === "unknown") {
      report("neutral");
    }
    // PRS items were put right at the test station before the result was recorded.
    const open = latest.defects.filter(({ severity }) => severity.toUpperCase() !== "PRS");
    if (open.length > 0) {
      const serious = open.some(({ severity }) => severityTone(severity) === "danger");
      report(
        serious ? "warning" : "attention",
        `The latest MOT (${latest.completedDate}) recorded ${open.length} ${open.length === 1 ? "item" : "items"} to look at, listed below.`,
      );
    }
  }

  const tone = (["warning", "attention", "neutral"] as const).find((each) => tones.has(each));
  return { tone: tone ?? "clear", reasons };
}
