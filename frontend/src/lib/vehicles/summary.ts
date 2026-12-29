import { sourceNote } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { answerLines } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import {
  MILEAGE_LABELS,
  resolveMileageStatus,
  resolveUlezStatus,
  ULEZ_SUMMARY_TEXT,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { withPlainDates } from "@/lib/vehicles/dates";

/** The car check as plain words, for "Copy summary". */
export function carSummary(audit: VehicleAuditResponse): string {
  const { vehicle, verification, motHistory } = audit;
  const ulezStatus = resolveUlezStatus(verification);
  const ulezText =
    ulezStatus === "unknown" ? "Not known (check with TfL)" : ULEZ_SUMMARY_TEXT[ulezStatus];
  return [
    `Kerbscope car check: ${vehicle.registrationNumber}`,
    ...answerLines(audit),
    `Vehicle: ${carName(vehicle)}`,
    `Fuel / Euro: ${vehicle.fuelType} / ${vehicle.euroStatus}`,
    `ULEZ: ${ulezText} (${verification.ulezReason})`,
    `Mileage check: ${MILEAGE_LABELS[resolveMileageStatus(audit)]}${verification.clockingDetected ? ` (${withPlainDates(verification.clockingFlags.join(" "))})` : ""}`,
    `MOT tests on file: ${wasMotHistoryRead(audit) ? motHistory.length : "Not checked"}`,
    sourceNote(audit),
    "MOT and vehicle records: Open Government Licence v3.0.",
  ].join("\n");
}
