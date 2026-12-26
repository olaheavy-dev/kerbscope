import { motCheck, taxCheck } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { todayInUk } from "@/lib/vehicles/checks";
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
  const mot = motCheck(audit, today).tone;
  if (mot === "warning" || (latest && motResultTone(latest.result) === "fail")) return "no-mot";
  if (mot !== "clear") return "mot-unclear";
  const tax = taxCheck(audit.vehicle, today).tone;
  if (tax === "attention") return "not-taxed";
  return tax === "clear" ? null : "tax-unclear";
}
