import { expect, it } from "vitest";
import type { MotDefect, MotTestRecord, VehicleAuditResponse } from "./auditClient";
import { sellerQuestions } from "./sellerQuestions";

const ALWAYS = [
  "Is any finance still owed on the car?",
  "Can I see the logbook (V5C) and the bills for any work?",
];
const item = (text: string, severity: string, extra = {}): MotDefect => ({
  text,
  severity,
  zone: "general",
  ...extra,
});
const mot = (defects: MotDefect[], result = "PASSED"): MotTestRecord => ({
  testNumber: result,
  completedDate: "2026-03-14",
  result,
  odometerMiles: 1,
  defects,
  expiryDate: null,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
});
const TODAY = "2026-12-25";
function car(
  motHistory: MotTestRecord[],
  vehicle: Partial<VehicleAuditResponse["vehicle"]> = {},
  rest: Partial<VehicleAuditResponse> = {},
): VehicleAuditResponse {
  return {
    vehicle: {
      registrationNumber: "AB12CDE",
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      colour: "BLUE",
      fuelType: "PETROL",
      engineCapacityCc: null,
      co2Emissions: null,
      euroStatus: "EURO 6",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      taxDueDate: null,
      motExpiryDate: null,
      dateOfLastV5CIssued: null,
      markedForExport: false,
      monthOfFirstRegistration: null,
      ...vehicle,
    },
    motHistory,
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 0,
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
    ...rest,
  };
}
const ask = (motHistory: MotTestRecord[], clockingDetected = false) => {
  const audit = car(motHistory);
  return sellerQuestions(
    { ...audit, verification: { ...audit.verification, clockingDetected } },
    TODAY,
  );
};

// Whatever the main answer tells people to ask about is on the list.
it.each([
  [
    "a recall that is not fixed",
    car([mot([])], {}, { recall: "Outstanding" }),
    "Will you have the safety recall fixed before I buy it?",
  ],
  ["export", car([mot([])], { markedForExport: true }), "Why is the car marked for export?"],
  [
    "an expired MOT",
    car([mot([])], { motStatus: "Not valid" }),
    "Will you get a new MOT before I buy it?",
  ],
  [
    "a fail with no items",
    car([mot([], "FAILED")]),
    "Why did it fail its MOT on 14 March 2026, and has it passed one since?",
  ],
  [
    "a result that is not recorded",
    car([mot([], "ABANDONED")]),
    "What was the result of the MOT on 14 March 2026?",
  ],
  [
    "a newer MOT that we could not read",
    car([{ ...mot([]), expiryDate: "2027-03-13" }], { motExpiryDate: "2027-11-01" }),
    "Can I see the newest MOT certificate?",
  ],
  [
    "a pass that DVLA does not know about",
    car([{ ...mot([]), expiryDate: "2027-03-13" }], { motStatus: "Not valid" }),
    "Can I see the newest MOT certificate?",
  ],
  [
    "a history that was not read",
    car([], {}, { motHistoryRead: false }),
    "Can I see the MOT certificates?",
  ],
  ["SORN", car([mot([])], { taxStatus: "SORN" }), "Why is the car declared off the road (SORN)?"],
])("asks about %s", (_, audit, question) => {
  expect(sellerQuestions(audit, TODAY)).toEqual([question, ...ALWAYS]);
});

it("always asks about finance and the papers", () => {
  expect(ask([])).toEqual(ALWAYS);
  expect(ask([mot([])])).toEqual(ALWAYS);
});

it("asks about an item by its short name, in the middle of a sentence", () => {
  const defects = [
    item("Offside rear tyre worn close to legal limit", "ADVISORY"),
    item("ABS warning lamp stays on", "ADVISORY"),
  ];
  expect(ask([mot(defects)])[0]).toBe(
    "The MOT on 14 March 2026 recorded: rear right tyre close to the legal limit; ABS warning lamp stays on. Have these been checked or put right?",
  );
});

it("puts the mileage first, then serious faults, then the rest", () => {
  const defects = [
    item("Tyre worn (5.2.3 (e))", "ADVISORY"),
    item("Brake pipe leaking.", "DANGEROUS"),
    item("Oil leak", "MINOR"),
    item("Lamp aim", "PRS"),
    item("Undertray fitted", "ADVISORY", { note: "PartNotSeen" }),
  ];
  expect(ask([mot(defects, "FAILED")], true)).toEqual([
    "Why did the mileage go down between two MOT tests?",
    "The MOT on 14 March 2026 recorded: Brake pipe leaking. Has this been put right, and has the car passed an MOT since?",
    "The MOT on 14 March 2026 recorded: Tyre worn; Oil leak. Have these been checked or put right?",
    ...ALWAYS,
  ]);
});

it("asks what was done between a fail and a pass on the same day", () => {
  expect(ask([mot([item("Lamp out", "MAJOR")], "FAILED"), mot([])])[0]).toBe(
    "What was done to the car between the failed MOT and the pass on 14 March 2026? Can I see the bill for it?",
  );
});

it("asks what was done between a fail on an earlier day and the pass, and for the bill", () => {
  const failed = {
    ...mot([item("Sill corroded", "MAJOR")], "FAILED"),
    completedDate: "2026-03-12",
  };
  expect(ask([failed, mot([])])[0]).toBe(
    "What was done to the car between the failed MOT on 12 March 2026 and the pass on 14 March 2026? Can I see the bill for it?",
  );
});
