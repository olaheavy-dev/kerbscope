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
    defects: ReadonlyArray<{ severity: string; text: string }>;
  }>;
  verification: Pick<MileageAndUlezReport, "ulezStatus" | "ulezCompliant" | "clockingDetected">;
}

export const SUMMARY_LABELS: Record<SummaryTone, string> = {
  clear: "These checks found no problems",
  attention: "Some things to look at",
  warning: "Problems found",
  neutral: "Not everything could be checked",
};

export const SUMMARY_ICON_CLASS: Record<SummaryTone, string> = {
  clear: "text-accent-primary",
  attention: "text-status-warning",
  warning: "text-status-danger",
  neutral: "text-text-secondary",
};

/** Today in the UK as YYYY-MM-DD, so it compares with the dates DVLA and DVSA send. */
export function todayInUk(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
}

function saysNotValid(motStatus: string): boolean {
  const status = motStatus.toLowerCase();
  return status.includes("not valid") || status.includes("expired");
}

/** The latest DVSA test, when it is a pass that has not run out. */
function currentPass(audit: SummaryAudit, today: string) {
  const latest = audit.motHistory.at(-1);
  return latest?.expiryDate && latest.expiryDate >= today && motResultTone(latest.result) === "pass"
    ? latest
    : null;
}

/**
 * Why the MOT is not valid, or null. DVLA and DVSA answers are cached apart for a day, so either can
 * be behind: "Valid" can outlive its expiry date, and "Not valid" can outlive a renewal.
 */
export function motProblem(audit: SummaryAudit, today = todayInUk()): string | null {
  if (currentPass(audit, today)) return null;
  if (saysNotValid(audit.vehicle.motStatus)) return "The MOT is not valid.";
  const expiry = [audit.vehicle.motExpiryDate, audit.motHistory.at(-1)?.expiryDate]
    .filter((date) => date != null)
    .sort()
    .at(-1);
  return expiry && expiry < today ? `The MOT ran out on ${expiry}.` : null;
}

const NAMED_ITEMS = 3;

/** The colour of the summary shield. Green needs every check to have run and found nothing. */
export function resolveCheckSummary(
  audit: SummaryAudit,
  today = todayInUk(),
): { tone: SummaryTone; reasons: string[] } {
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

  const mot = motProblem(audit, today);
  const pass = currentPass(audit, today);
  if (mot) {
    report("warning", mot);
  } else if (pass && saysNotValid(audit.vehicle.motStatus)) {
    report(
      "attention",
      `DVLA says the MOT is not valid, but DVSA has a pass on ${pass.completedDate} that lasts until ${pass.expiryDate}. DVLA's record may be behind.`,
    );
  } else if (!pass && audit.vehicle.motStatus.toLowerCase() !== "valid") {
    report("neutral", "The MOT status is not known.");
  }

  const tax = audit.vehicle.taxStatus.toLowerCase();
  if (tax === "sorn") {
    report("attention", "The car is declared off the road (SORN).");
  } else if (tax === "untaxed" || tax.startsWith("not taxed")) {
    report("warning", "The car is not taxed.");
  } else if (tax !== "taxed") {
    report("neutral", "The tax status is not known.");
  } else if (audit.vehicle.taxDueDate && audit.vehicle.taxDueDate < today) {
    report("attention", `The tax was due on ${audit.vehicle.taxDueDate}. Check that it was paid.`);
  }

  const latest = audit.motHistory.at(-1);
  if (latest) {
    const result = motResultTone(latest.result);
    if (result === "fail") {
      report("warning", `The latest MOT (${latest.completedDate}) was a fail.`);
    } else if (result === "unknown") {
      report("neutral", `The result of the latest MOT (${latest.completedDate}) is not recorded.`);
    }
    // PRS items were put right at the test station before the result was recorded.
    const open = latest.defects.filter(({ severity }) => severity.toUpperCase() !== "PRS");
    if (open.length > 0) {
      const serious = open.some(({ severity }) => severityTone(severity) === "danger");
      const named = open.slice(0, NAMED_ITEMS).map(({ text }) => text.replace(/\.$/, ""));
      const more = open.length - named.length;
      report(
        serious ? "warning" : "attention",
        `The latest MOT (${latest.completedDate}) recorded ${open.length} ${open.length === 1 ? "item" : "items"}: ${named.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`,
      );
    }
  }

  const tone = (["warning", "attention", "neutral"] as const).find((each) => tones.has(each));
  return { tone: tone ?? "clear", reasons };
}
