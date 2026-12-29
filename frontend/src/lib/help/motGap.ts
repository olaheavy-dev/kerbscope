import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

/** "no-answer" means that DVSA told us nothing. "missing-test" means a car with no test, that should have one. */
export type MotGap = "none" | "no-answer" | "missing-test";

/**
 * A car must be tested by the third anniversary of its registration in Great Britain
 * (https://www.gov.uk/getting-an-mot) and by the fourth in Northern Ireland. We do not know where a car was
 * registered, so only after the fourth is a test surely due.
 */
const FIRST_TEST_AFTER_YEARS = 4;
/** A vehicle built or first registered over 40 years ago can need no MOT (https://www.gov.uk/historic-vehicles). */
const HISTORIC_AFTER_YEARS = 40;

export function motGap(
  audit: Pick<VehicleAuditResponse, "motHistory" | "motHistoryRead"> & {
    provenance: Pick<VehicleAuditResponse["provenance"], "motSource">;
    vehicle: Pick<
      VehicleAuditResponse["vehicle"],
      "monthOfFirstRegistration" | "yearOfManufacture"
    >;
  },
  today: string,
): MotGap {
  if (audit.motHistory.length > 0) return "none";
  const { motSource } = audit.provenance;
  // A read that found no record also counts as not read, so the source tells the two apart.
  if (!audit.motHistoryRead && (motSource === "unavailable" || motSource === "unconfigured"))
    return "no-answer";
  const { monthOfFirstRegistration: registered, yearOfManufacture: made } = audit.vehicle;
  // Without the month of first registration we cannot tell, so we say nothing is missing.
  if (!registered) return "none";
  const year = Number(today.slice(0, 4));
  const oldest = Math.min(Number(registered.slice(0, 4)), made ?? Infinity);
  if (year - oldest >= HISTORIC_AFTER_YEARS) return "none";
  const lastSureMonth = `${year - FIRST_TEST_AFTER_YEARS}${today.slice(4, 7)}`;
  return registered.slice(0, 7) < lastSureMonth ? "missing-test" : "none";
}
