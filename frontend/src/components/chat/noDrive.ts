import { motCheck, taxCheck } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { todayInUk, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { carRecall } from "@/lib/vehicles/recalls";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";
import type { NoDrive } from "@/lib/vehicles/viewing";

/** Why this car must not be driven yet, or null when its records give no reason. */
export function noDriveReason(audit: VehicleAuditResponse, today = todayInUk()): NoDrive | null {
  const latest = audit.motHistory.at(-1);
  const isSerious = latestFaults(audit.motHistory).some(
    (fault) => !isFixedDuringTest(fault) && severityTone(fault.severity) === "danger",
  );
  if (isSerious) return "faults";
  if (carRecall(audit) === "to-fix") return "recall";
  const { tone: mot, first } = motCheck(audit, today);
  if (mot === "warning" || (latest && motResultTone(latest.result) === "fail")) return "no-mot";
  // DVLA can say "Valid" while the newest test, which may list a serious fault, is one that we cannot read.
  const isUnread =
    !wasMotHistoryRead(audit) ||
    hasUnreadNewerMot(audit) ||
    (latest !== undefined && motResultTone(latest.result) === "unknown");
  if ((mot !== "clear" && !first) || isUnread) return "mot-unclear";
  const tax = taxCheck(audit.vehicle, today).tone;
  if (tax === "attention") return "not-taxed";
  return tax === "clear" ? null : "tax-unclear";
}
