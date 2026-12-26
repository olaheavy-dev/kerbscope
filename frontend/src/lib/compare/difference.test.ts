import { expect, it } from "vitest";

import { differenceLines, howTheyDiffer } from "@/lib/compare/difference";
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
const SAME_AGE = "Both cars are from 2017.";
const TWO = { defects: [item("Front brake disc worn"), item("Bush worn")] };
const HOSE = item("Hose damaged", "DANGEROUS");
const DROP: Changes = { verification: { clockingDetected: true, clockingFlags: ["Drop"] } };
const NO_TESTS: Changes = { motHistory: [] };
const UNREAD: Changes = { motHistory: [], motHistoryRead: false };
const FAILED: Changes = { last: { result: "FAILED" } };
const NOT_RECORDED: Changes = { last: { result: "ABANDONED" } };
const FAILED_BEFORE: Changes = { motHistory: [FIRST, FAILED_FIRST, LAST] };
/** DVLA has a later date than any test that we read. */
const NEWER: Changes = { vehicle: { motExpiryDate: "2027-12-01" } };
const EXPIRED: Changes = {
  vehicle: { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
  motHistory: [test("2024-03-14"), FIRST],
};
const PAYS: Changes = { verification: { ulezStatus: "NotCompliant", ulezCompliant: false } };
const zone = "in London's Ultra Low Emission Zone.";

it.each<[string, Changes, Changes, string]>([
  // Age and miles.
  [
    "newer, with fewer miles and a clean MOT",
    { last: TWO },
    { vehicle: { yearOfManufacture: 2021 }, last: { odometerMiles: 46_000 } },
    "The Golf is 4 years newer and has 8,120 fewer miles on record. The last MOT noted 2 things to ask about on the Fiesta, and none on the Golf.",
  ],
  [
    "the first car is newer, and the second has fewer miles",
    { vehicle: { yearOfManufacture: 2019 }, last: { defects: [item("Bush worn")] } },
    { last: { ...TWO, odometerMiles: 46_000 } },
    "The Fiesta is 2 years newer. The Golf has 8,120 fewer miles on record. The last MOT noted 2 things to ask about on the Golf, and 1 thing on the Fiesta.",
  ],
  [
    "one year apart, which can be one month",
    {},
    { vehicle: { yearOfManufacture: 2018 } },
    `The Fiesta was made in 2017, and the Golf in 2018. ${NOTHING}`,
  ],
  ["the same", {}, {}, `${SAME_AGE} ${NOTHING}`],
  [
    "a year that is not known",
    { vehicle: { yearOfManufacture: null } },
    {},
    `We do not know what year the Fiesta was made. ${NOTHING}`,
  ],
  [
    "readings that are far apart",
    {
      motHistory: [FIRST, { ...LAST, completedDate: "2026-09-14", expiryDate: "2027-09-13" }],
      vehicle: { motExpiryDate: "2027-09-13" },
    },
    { last: { odometerMiles: 50_000 } },
    `${SAME_AGE} The Golf has 4,120 fewer miles on record, but the readings are about 6 months apart. ${NOTHING}`,
  ],
  // Recalls.
  [
    "a recall to fix on one car, and nothing known about the other",
    {},
    { recall: "Outstanding" },
    "The Golf has a safety recall that still needs fixing. We do not know if the Fiesta has a recall to fix.",
  ],
  [
    "a recall to fix on one car, and none on the other",
    { recall: "Outstanding" },
    { recall: "NoneOutstanding" },
    "The Fiesta has a safety recall that still needs fixing. We found nothing that serious on the Golf.",
  ],
  [
    "a recall to fix on both",
    { recall: "Outstanding" },
    { recall: "Outstanding" },
    "Both cars have a safety recall that still needs fixing.",
  ],
  ["nothing known about recalls", { recall: "Unknown" }, {}, `${SAME_AGE} ${NOTHING}`],
  // The last MOT.
  [
    "the same number of things",
    { last: TWO },
    { last: TWO },
    `${SAME_AGE} The last MOT noted 2 things to ask about on each car.`,
  ],
  [
    "an item fixed during the test, which is not there any more",
    { last: { defects: [item("Bulb not working", "PRS")] } },
    {},
    `${SAME_AGE} ${NOTHING}`,
  ],
  // A serious problem.
  [
    "a drop in the mileage takes the place of age and clean tests",
    {},
    { ...DROP, vehicle: { yearOfManufacture: 2021 } },
    "The mileage of the Golf went down between two MOTs. We found nothing that serious on the Fiesta.",
  ],
  ["a drop on both", DROP, DROP, "The mileage of both cars went down between two MOTs."],
  [
    "a fail",
    FAILED,
    {},
    "The Fiesta failed its last MOT. We found nothing that serious on the Golf.",
  ],
  ["two fails", FAILED, FAILED, "Both cars failed their last MOT."],
  [
    "a fail with no valid MOT, beside one with a valid MOT",
    { ...FAILED, vehicle: { motStatus: "Not valid" } },
    FAILED,
    "The Fiesta failed its last MOT and has no valid MOT. The Golf failed its last MOT.",
  ],
  ["two cars with no valid MOT", EXPIRED, EXPIRED, "Neither car has a valid MOT."],
  [
    "a serious fault on one of two expired MOTs",
    { ...EXPIRED, motHistory: [test("2024-03-14"), { ...FIRST, defects: [HOSE] }] },
    EXPIRED,
    "Neither car has a valid MOT. The Fiesta has a serious fault on its last MOT. The last MOT noted 1 thing to ask about on the Fiesta.",
  ],
  [
    "a serious fault on both",
    { last: { defects: [HOSE] } },
    { last: { defects: [HOSE] } },
    "Both cars have a serious fault on their last MOT. The last MOT noted 1 thing to ask about on the Fiesta. The last MOT noted 1 thing to ask about on the Golf.",
  ],
  [
    "a fail that a newer MOT may have put right",
    { ...FAILED, ...NEWER },
    {},
    "The last MOT that we could read for the Fiesta was a fail. DVLA shows a newer MOT for the Fiesta that we could not read. We found nothing that serious on the Golf.",
  ],
  // The other car's problems and unknowns stay beside a serious one.
  [
    "a drop beside failed tests and an export marker",
    DROP,
    { ...FAILED_BEFORE, vehicle: { markedForExport: true } },
    "The mileage of the Fiesta went down between two MOTs. The Golf failed a test before it passed. The Golf is marked for export.",
  ],
  [
    "a drop beside a car that we could not read",
    DROP,
    UNREAD,
    "The mileage of the Fiesta went down between two MOTs. We could not read the MOT tests of the Golf.",
  ],
  [
    "a fail beside a car with one reading",
    FAILED,
    { motHistory: [LAST] },
    "The Fiesta failed its last MOT. We could not check the mileage of the Golf.",
  ],
  [
    "a fail beside costs, which are in the checks below",
    FAILED,
    { ...PAYS, vehicle: { taxStatus: "SORN" } },
    "The Fiesta failed its last MOT. We found nothing that serious on the Golf.",
  ],
  [
    "the car with a serious problem first, also when it is the second car",
    FAILED_BEFORE,
    FAILED,
    "The Golf failed its last MOT. The Fiesta failed a test before it passed.",
  ],
  [
    "a drop beside a fault with no grade",
    DROP,
    { last: { defects: [item("Brake pipe", "UNKNOWN")] } },
    "The mileage of the Fiesta went down between two MOTs. The record does not say how serious a fault on the Golf is. The last MOT noted 1 thing to ask about on the Golf.",
  ],
  [
    "a drop beside things to ask about",
    DROP,
    { last: TWO },
    "The mileage of the Fiesta went down between two MOTs. The last MOT noted 2 things to ask about on the Golf. We found nothing that serious on the Golf.",
  ],
  [
    "a serious fault on the last MOT that we could read",
    { ...NEWER, last: { defects: [HOSE] } },
    {},
    "The Fiesta has a serious fault on its last MOT that we could read. DVLA shows a newer MOT for the Fiesta that we could not read. The last MOT that we could read noted 1 thing to ask about on the Fiesta. We found nothing that serious on the Golf.",
  ],
  [
    "a fail, and an MOT status that is not known",
    { ...FAILED, vehicle: { motStatus: "Unknown", motExpiryDate: null } },
    FAILED,
    "Both cars failed their last MOT. We do not know if the MOT of the Fiesta is valid.",
  ],
  // Not known, which is never good.
  [
    "no tests",
    {},
    NO_TESTS,
    `${SAME_AGE} The last MOT noted nothing to ask about on the Fiesta. There are no MOT tests on record for the Golf.`,
  ],
  [
    "tests that we could not read",
    UNREAD,
    { last: TWO },
    `${SAME_AGE} The last MOT noted 2 things to ask about on the Golf. We could not read the MOT tests of the Fiesta.`,
  ],
  [
    "a result that is not recorded, with things to ask about",
    { last: { ...TWO, result: "ABANDONED" } },
    {},
    `${SAME_AGE} The last MOT noted 2 things to ask about on the Fiesta. The last MOT noted nothing to ask about on the Golf. The result of the last MOT of the Fiesta is not recorded.`,
  ],
  [
    "a newer MOT that we could not read, so the miles are not compared",
    { ...NEWER, last: { odometerMiles: 46_000 } },
    {},
    `${SAME_AGE} The last MOT noted nothing to ask about on the Golf. DVLA shows a newer MOT for the Fiesta that we could not read.`,
  ],
  [
    "one reading, so the miles are not compared",
    { motHistory: [LAST] },
    { last: { odometerMiles: 90_000 } },
    `${SAME_AGE} ${NOTHING} We could not check the mileage of the Fiesta.`,
  ],
  [
    "records that disagree",
    { vehicle: { motStatus: "Not valid" } },
    {},
    `${SAME_AGE} ${NOTHING} DVLA and DVSA disagree about the MOT of the Fiesta.`,
  ],
  [
    "an MOT status that is not known",
    {
      vehicle: { motStatus: "Unknown", motExpiryDate: null },
      motHistory: [FIRST, { ...LAST, expiryDate: null }].map((one) => ({
        ...one,
        expiryDate: null,
      })),
    },
    {},
    `${SAME_AGE} ${NOTHING} We do not know if the MOT of the Fiesta is valid.`,
  ],
  // Failed tests, export, tax and ULEZ.
  [
    "a failed test before the pass, on one car",
    FAILED_BEFORE,
    {},
    `${SAME_AGE} ${NOTHING} The Fiesta failed a test before it passed.`,
  ],
  [
    "failed tests on both cars",
    FAILED_BEFORE,
    FAILED_BEFORE,
    `${SAME_AGE} ${NOTHING} Both cars failed a test before they passed.`,
  ],
  [
    "more failed tests on one car",
    { motHistory: [FIRST, FAILED_FIRST, FAILED_FIRST, FAILED_FIRST, LAST] },
    FAILED_BEFORE,
    `${SAME_AGE} ${NOTHING} The Fiesta failed 3 tests before it passed. The Golf failed a test before it passed.`,
  ],
  [
    "export, and a car that DVLA does not say it for",
    { vehicle: { markedForExport: true } },
    { vehicle: { markedForExport: null } },
    `${SAME_AGE} ${NOTHING} The Fiesta is marked for export. DVLA does not say if the Golf is marked for export.`,
  ],
  [
    "SORN and not taxed",
    { vehicle: { taxStatus: "SORN" } },
    { vehicle: { taxStatus: "Untaxed" } },
    `${SAME_AGE} ${NOTHING} The Fiesta is declared off the road (SORN). The Golf is not taxed.`,
  ],
  [
    "the same costs on both cars",
    { ...PAYS, vehicle: { taxStatus: "SORN" } },
    { ...PAYS, vehicle: { taxStatus: "SORN" } },
    `${SAME_AGE} ${NOTHING} Both cars are declared off the road (SORN). You pay to drive either car ${zone}`,
  ],
  [
    "two cars that are not taxed",
    { vehicle: { taxStatus: "Untaxed" } },
    { vehicle: { taxStatus: "Untaxed" } },
    `${SAME_AGE} ${NOTHING} Neither car is taxed.`,
  ],
  [
    "readings a little more than 3 months apart",
    { motHistory: [FIRST, { ...LAST, completedDate: "2026-06-28" }] },
    { last: { odometerMiles: 50_000 } },
    `${SAME_AGE} The Golf has 4,120 fewer miles on record, but the readings are about 3 months apart. ${NOTHING}`,
  ],
  [
    "tax and ULEZ that are not known",
    { vehicle: { taxStatus: "Unknown" }, verification: { ulezStatus: "Unknown" } },
    {},
    `${SAME_AGE} ${NOTHING} We are not sure if the Fiesta is taxed. We are not sure if you pay to drive the Fiesta ${zone}`,
  ],
  [
    "ULEZ, with the car that is not known first",
    { verification: { ulezStatus: "Unknown" } },
    PAYS,
    `${SAME_AGE} ${NOTHING} We are not sure if you pay to drive the Fiesta ${zone} You pay to drive the Golf ${zone}`,
  ],
  ["ULEZ on one car", {}, PAYS, `${SAME_AGE} ${NOTHING} You pay to drive the Golf ${zone}`],
  ...(["ProbablyNotCompliant", "ProbablyCompliant", "Unknown"] as const).map(
    (ulezStatus): [string, Changes, Changes, string] => [
      `ULEZ beside ${ulezStatus}`,
      PAYS,
      { verification: { ulezStatus } },
      `${SAME_AGE} ${NOTHING} You pay to drive the Fiesta ${zone} We are not sure if you pay to drive the Golf ${zone}`,
    ],
  ),
])("%s", (_, one, two, words) => {
  expect(howTheyDiffer([car("FIESTA", one), car("GOLF", two)], TODAY)).toBe(words);
});

// Whatever the records are, what is not known about a car is said, also beside a serious problem.
it.each([
  ["could not read the MOT tests of the Golf", UNREAD],
  ["no MOT tests on record for the Golf", NO_TESTS],
  ["newer MOT for the Golf", NEWER],
  ["last MOT of the Golf is not recorded", NOT_RECORDED],
  ["disagree about the MOT of the Golf", { vehicle: { motStatus: "Not valid" } }],
] as [string, Changes][])("always says: %s", (words, golf) => {
  for (const fiesta of [{}, DROP, FAILED, EXPIRED]) {
    const text = howTheyDiffer([car("FIESTA", fiesta), car("GOLF", golf)], TODAY);
    expect(text).toContain(words);
    expect(text).not.toContain("nothing that serious on the Golf");
  }
});

it("names two cars of the same model by their plates", () => {
  const other = car("FIESTA", { ...DROP, vehicle: { registrationNumber: "BD18 KMI" } });
  expect(howTheyDiffer([car("FIESTA"), other], TODAY)).toBe(
    "The mileage of BD18 KMI went down between two MOTs. We found nothing that serious on YP17 KRI.",
  );
});

// What both cars share is said once, for both.
it.each<[string, Changes]>([
  ["The last MOT that we could read for each car was a fail.", { ...FAILED, ...NEWER }],
  ["We could not read the MOT tests of either car.", UNREAD],
  ["There are no MOT tests on record for either car.", NO_TESTS],
  ["DVLA shows a newer MOT for each car that we could not read.", NEWER],
  ["The result of the last MOT is not recorded for either car.", NOT_RECORDED],
  ["DVLA and DVSA disagree about the MOT of each car.", { vehicle: { motStatus: "Not valid" } }],
  [
    "We do not know if the MOT of either car is valid.",
    { ...FAILED, vehicle: { motStatus: "Unknown", motExpiryDate: null } },
  ],
  ["We could not check the mileage of either car.", { motHistory: [LAST] }],
  ["Both cars are marked for export.", { vehicle: { markedForExport: true } }],
  ["We do not know what year either car was made.", { vehicle: { yearOfManufacture: null } }],
  ["We are not sure if either car is taxed.", { vehicle: { taxStatus: "Unknown" } }],
  [
    "The record does not say how serious a fault on each car is.",
    { last: { defects: [item("Brake pipe", "UNKNOWN")] } },
  ],
  [
    "We are not sure if you pay to drive either car in London's Ultra Low Emission Zone.",
    { verification: { ulezStatus: "Unknown" } },
  ],
])("for both cars: %s", (words, both) => {
  expect(howTheyDiffer([car("FIESTA", both), car("GOLF", both)], TODAY)).toContain(words);
});

it("gives one line for what is about both cars, and one for each car, the worst first", () => {
  const golf = car("GOLF", { ...DROP, last: TWO });
  expect(differenceLines([car("FIESTA", FAILED_BEFORE), golf], TODAY)).toEqual({
    both: "",
    each: [
      "The mileage of the Golf went down between two MOTs. The last MOT noted 2 things to ask about on the Golf.",
      "The Fiesta failed a test before it passed.",
    ],
  });
  expect(differenceLines([car("FIESTA", { last: TWO }), car("GOLF")], TODAY)).toEqual({
    both: `${SAME_AGE} The last MOT noted 2 things to ask about on the Fiesta, and none on the Golf.`,
    each: [],
  });
});

it("says how many faults each car has when both failed", () => {
  const one = car("FIESTA", { last: { ...TWO, result: "FAILED" } });
  const two = car("GOLF", { last: { defects: [HOSE], result: "FAILED" } });
  expect(differenceLines([one, two], TODAY)).toEqual({
    both: "Both cars failed their last MOT.",
    each: [
      "The last MOT noted 2 things to ask about on the Fiesta.",
      "The last MOT noted 1 thing to ask about on the Golf.",
    ],
  });
});
