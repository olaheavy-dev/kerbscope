import { expect, it } from "vitest";

import { howTheyDiffer } from "@/lib/compare/difference";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const TODAY = "2026-12-26";
const test = (completedDate: string, more: Partial<MotTestRecord> = {}): MotTestRecord => ({
  testNumber: completedDate,
  completedDate,
  result: "PASSED",
  odometerMiles: 45_000,
  defects: [],
  expiryDate: null,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
  ...more,
});
const item = (text: string, severity = "ADVISORY") => ({ text, severity, zone: "general" });
const FIRST = test("2025-03-14", { expiryDate: "2026-03-13" });
const LAST = test("2026-03-14", { odometerMiles: 54_120, expiryDate: "2027-03-13" });
const FAILED_FIRST = test("2026-03-12", {
  odometerMiles: 54_100,
  result: "FAILED",
  defects: [item("Rear sill corroded", "MAJOR")],
});

type Changes = Partial<Omit<VehicleAuditResponse, "vehicle" | "verification">> & {
  vehicle?: Partial<VehicleAuditResponse["vehicle"]>;
  verification?: Partial<VehicleAuditResponse["verification"]>;
  /** What the last MOT is, on top of a clean pass. */
  last?: Partial<MotTestRecord>;
};
const car = (model: string, { vehicle, verification, last, ...rest }: Changes = {}) =>
  ({
    vehicle: {
      registrationNumber: model === "FIESTA" ? "YP17 KRI" : "LD21 VWI",
      make: "FORD",
      model,
      yearOfManufacture: 2017,
      fuelType: "PETROL",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      taxDueDate: "2027-03-01",
      motExpiryDate: "2027-03-13",
      markedForExport: false,
      ...vehicle,
    },
    motHistory: [FIRST, { ...LAST, ...last }],
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 9_040,
      ...verification,
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
    ...rest,
  }) as VehicleAuditResponse;

const NOTHING = "The last MOT noted nothing to ask about on either car.";
const TWO = { defects: [item("Front brake disc worn"), item("Bush worn")] };
const DROP: Changes = { verification: { clockingDetected: true, clockingFlags: ["Drop"] } };
const NO_TESTS: Changes = { motHistory: [] };
const UNREAD: Changes = { motHistory: [], motHistoryRead: false };
const EXPIRED: Changes = {
  vehicle: { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
  motHistory: [test("2024-03-14"), FIRST],
};

it.each<[string, Changes, Changes, string]>([
  [
    "newer, with fewer miles and a clean MOT",
    { last: TWO },
    { vehicle: { yearOfManufacture: 2021 }, last: { odometerMiles: 46_000 } },
    "The Golf is 4 years newer and has 8,120 fewer miles on record. The last MOT noted 2 things to ask about on the Fiesta, and none on the Golf.",
  ],
  [
    "newer, but the other has fewer miles",
    { last: { odometerMiles: 46_000 } },
    { vehicle: { yearOfManufacture: 2018 } },
    `The Golf is 1 year newer. The Fiesta has 8,120 fewer miles on record. ${NOTHING}`,
  ],
  ["the same", {}, {}, `Both cars are from 2017. ${NOTHING}`],
  ["a year that is not known", { vehicle: { yearOfManufacture: null } }, {}, NOTHING],
  [
    "the same number of things",
    { last: TWO },
    { last: TWO },
    "Both cars are from 2017. The last MOT noted 2 things to ask about on each car.",
  ],
  [
    "a drop in the mileage of one car, before all else",
    { last: TWO },
    { ...DROP, vehicle: { yearOfManufacture: 2021 } },
    "The mileage of the Golf went down between two MOTs. No drop was found on the Fiesta.",
  ],
  ["a drop on both", DROP, DROP, "The mileage of both cars went down between two MOTs."],
  [
    "a drop beside a car that was not checked",
    DROP,
    UNREAD,
    "The mileage of the Fiesta went down between two MOTs. We could not check the mileage of the Golf.",
  ],
  [
    "one car that failed",
    { last: { result: "FAILED", defects: [item("Hose damaged", "DANGEROUS")] } },
    {},
    "The Fiesta failed its last MOT. The Golf passed its last MOT.",
  ],
  [
    "one car that failed beside a car with no tests",
    { last: { result: "FAILED" } },
    NO_TESTS,
    "The Fiesta failed its last MOT. There are no MOT tests on record for the Golf.",
  ],
  [
    "the second car failed, and still comes first",
    {},
    { last: { result: "FAILED" } },
    "The Golf failed its last MOT. The Fiesta passed its last MOT.",
  ],
  [
    "two cars that failed",
    { last: { result: "FAILED" } },
    { last: { result: "FAILED" } },
    "Both cars failed their last MOT.",
  ],
  [
    "one car with no valid MOT",
    EXPIRED,
    { last: { result: "FAILED" } },
    "The Fiesta has no valid MOT. The Golf failed its last MOT.",
  ],
  ["two cars with no valid MOT", EXPIRED, EXPIRED, "Neither car has a valid MOT."],
  [
    "a serious fault on a pass",
    { last: { defects: [item("Hose damaged", "DANGEROUS")] } },
    {},
    "The Fiesta has a serious fault on its last MOT. The Golf passed its last MOT.",
  ],
  [
    "no tests, which is never good",
    {},
    NO_TESTS,
    "Both cars are from 2017. The last MOT noted nothing to ask about on the Fiesta. There are no MOT tests on record for the Golf.",
  ],
  [
    "tests that we could not read",
    UNREAD,
    { last: TWO },
    "Both cars are from 2017. The last MOT noted 2 things to ask about on the Golf. We could not read the MOT tests of the Fiesta.",
  ],
  [
    "a result that is not recorded",
    { last: { result: "ABANDONED" } },
    {},
    "Both cars are from 2017. The last MOT noted nothing to ask about on the Golf. The result of the last MOT of the Fiesta is not recorded.",
  ],
  [
    "one reading, so the miles are not compared",
    { motHistory: [LAST] },
    { last: { odometerMiles: 90_000 } },
    `Both cars are from 2017. We could not check the mileage of the Fiesta. ${NOTHING}`,
  ],
  [
    "a failed test before the pass",
    { motHistory: [FIRST, FAILED_FIRST, LAST] },
    {},
    `Both cars are from 2017. ${NOTHING} The Fiesta failed a test before it passed.`,
  ],
  [
    "export and ULEZ",
    { vehicle: { markedForExport: true } },
    { verification: { ulezStatus: "NotCompliant", ulezCompliant: false } },
    `Both cars are from 2017. ${NOTHING} The Fiesta is marked for export. You pay to drive the Golf in London's Ultra Low Emission Zone.`,
  ],
])("%s", (_, one, two, words) => {
  expect(howTheyDiffer([car("FIESTA", one), car("GOLF", two)], TODAY)).toBe(words);
});

it("names two cars of the same model by their plates", () => {
  const other = car("FIESTA", { vehicle: { registrationNumber: "BD18 KMI" }, ...DROP });
  expect(howTheyDiffer([car("FIESTA"), other], TODAY)).toBe(
    "The mileage of BD18 KMI went down between two MOTs. No drop was found on YP17 KRI.",
  );
});
