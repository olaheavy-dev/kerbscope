import { expect, it } from "vitest";

import { noDriveReason } from "@/components/chat/noDrive";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const TODAY = "2026-12-26";
const car = (vehicle: object = {}, test: object = {}, more: object = {}) =>
  ({
    vehicle: {
      motStatus: "Valid",
      motExpiryDate: "2027-03-13",
      taxStatus: "Taxed",
      taxDueDate: "2027-03-01",
      ...vehicle,
    },
    motHistory: [
      {
        completedDate: "2026-03-14",
        result: "PASSED",
        expiryDate: "2027-03-13",
        odometerMiles: 50_000,
        odometerAvailable: true,
        defects: [],
        ...test,
      },
    ],
    motHistoryRead: true,
    recall: "Unknown",
    provenance: { vehicleSource: "live-production", motSource: "live-production" },
    ...more,
  }) as unknown as VehicleAuditResponse;
const item = (severity: string) => ({ text: "Brake hose", severity, zone: "front_left_brake" });

it.each([
  ["a car with nothing against it", car(), null],
  ["a small item", car({}, { defects: [item("ADVISORY")] }), null],
  ["a serious item", car({}, { defects: [item("DANGEROUS")] }), "faults"],
  ["a serious item that was fixed in the test", car({}, { defects: [item("PRS")] }), null],
  ["a recall to fix", car({}, {}, { recall: "Outstanding" }), "recall"],
  ["a fail while DVLA says valid", car({}, { result: "FAILED", expiryDate: null }), "no-mot"],
  [
    "an MOT that ran out",
    car(
      { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
      { completedDate: "2025-03-14", expiryDate: "2026-03-13" },
    ),
    "no-mot",
  ],
  ["records that disagree", car({ motStatus: "Not valid", motExpiryDate: null }), "mot-unclear"],
  ["a result that we do not know", car({}, { result: "UNKNOWN" }), "mot-unclear"],
  ["a newer MOT that we could not read", car({ motExpiryDate: "2027-11-30" }), "mot-unclear"],
  [
    "a history that we could not read",
    car({}, {}, { motHistory: [], motHistoryRead: false }),
    "mot-unclear",
  ],
  ["a new car with no MOT yet", car({}, {}, { motHistory: [] }), null],
  [
    "a car that is too new for an MOT, with no word from DVLA",
    car(
      {
        motStatus: "No details held by DVLA",
        motExpiryDate: null,
        monthOfFirstRegistration: "2025-06",
        typeApproval: "M1",
      },
      {},
      { motHistory: [] },
    ),
    null,
  ],
  [
    "a car with no MOT and no date for its first one",
    car({ motStatus: "No details held by DVLA", motExpiryDate: null }, {}, { motHistory: [] }),
    "mot-unclear",
  ],
  ["SORN with a valid MOT", car({ taxStatus: "SORN" }), "not-taxed"],
  ["no tax", car({ taxStatus: "Untaxed" }), "not-taxed"],
  ["tax not known", car({ taxStatus: "" }), "tax-unclear"],
])("%s", (_, audit, reason) => expect(noDriveReason(audit, TODAY)).toBe(reason));
