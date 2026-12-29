import { expect, it } from "vitest";

import type { SimilarCars, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  failedHeadline,
  isSimilarQuestion,
  mileageForAge,
  partsOnLastMot,
  percent,
  readySimilarCars,
  wholeName,
  yearsOld,
} from "@/lib/vehicles/similarCars";

const SAMPLE_AUDIT: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "RED",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: null,
    motExpiryDate: null,
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: null,
  },
  motHistory: ["2025-03-14", "2026-03-14"].map((completedDate, index) => ({
    testNumber: completedDate,
    completedDate,
    result: "PASSED",
    odometerMiles: 45_000 + index * 9_000,
    defects: [],
    expiryDate: null,
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  })),
  motHistoryRead: true,
  verification: {
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9000,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
};

it.each([
  "What do cars like YP17 KRI fail on?",
  "What do cars like this fail on?",
  "What do similar cars fail on?",
  "Similar cars",
  "Show me similar cars",
  "What are the common faults on this car?",
  "What usually goes wrong with it?",
  "Any known issues with this car?",
  "Do these cars fail their MOT a lot?",
  "What problems does this model have?",
  "Is the mileage normal for its age?",
  "Is that a high mileage for its age?",
  "Is it normal mileage compared with cars like this?",
])("answers %s from the open results", (text) => expect(isSimilarQuestion(text)).toBe(true));

it.each([
  "Is this a good buy?",
  "What did it fail on?",
  "Why did this car fail its MOT?",
  "What does this advisory mean?",
  "What are common MOT failures?",
  "How much do similar cars cost?",
  "Can I find similar cars for sale?",
  "Can I reject it? It has the usual faults of these cars",
  "The dealer says this is a common fault on this car, what are my rights?",
  "What is the mileage?",
  "Has the mileage gone down?",
  "Is my quote normal for this car?",
  "Is it normal for the mileage to go down?",
  "Is the mileage too high for the warranty?",
  "Is the mileage too high for this finance deal?",
  "What mileage is right for the cambelt change for this car?",
  "The dealer knew about a known fault with my car, can I return it?",
  "Can I return it? It has a common fault",
  "Can I get compensation, it has a known fault",
  "The dealer hid a known fault on this car. What can I do?",
  "Is a known issue covered by the warranty on this car?",
  "Is the timing belt a common problem on this car?",
  "Does this model have a timing chain problem?",
  "Is it safe to drive with this common fault?",
  "How do I fix a common fault on this car?",
  "How often has this car failed?",
  "I have a problem with the seller of this model",
  "How many miles do cars like this do per gallon?",
])("leaves %s to the assistant", (text) => expect(isSimilarQuestion(text)).toBe(false));

it.each([
  [50, 1000, "Fewer than 1 in 10 failed their MOT first time"],
  [100, 1000, "About 1 in 10 failed their MOT first time"],
  [340, 1000, "About 1 in 3 failed their MOT first time"],
  [416, 1000, "About 2 in 5 failed their MOT first time"],
  [500, 1000, "About 1 in 2 failed their MOT first time"],
  [900, 1000, "More than 3 in 4 failed their MOT first time"],
])("says %i of %i as a fraction", (failed, tests, text) =>
  expect(failedHeadline(failed, tests)).toBe(text),
);

it("writes a percentage and an age", () => {
  expect([percent(340, 1000), percent(3, 1000), percent(0, 1000)]).toEqual([
    "34%",
    "Under 1%",
    "0%",
  ]);
  expect([yearsOld(0), yearsOld(1), yearsOld(9)]).toEqual([
    "less than 1 year old",
    "1 year old",
    "9 years old",
  ]);
});

const similar = readySimilarCars({
  status: "Ready",
  milesLow: 44_000,
  milesHigh: 79_900,
} as SimilarCars)!;
const withLast = (change: object) => ({
  ...SAMPLE_AUDIT,
  motHistory: SAMPLE_AUDIT.motHistory.map((test, index, all) =>
    index === all.length - 1 ? { ...test, ...change } : test,
  ),
});

it.each([
  [44_000, "Mileage: normal for its age"],
  [80_000, "Mileage: normal for its age"],
  [80_001, "Mileage: high for its age"],
  [43_999, "Mileage: low for its age"],
])("puts %i miles beside the rounded range that people see", (odometerMiles, heading) => {
  expect(mileageForAge(withLast({ odometerMiles }), similar)).toMatchObject({
    heading,
    own: odometerMiles,
    high: 80_000,
  });
});

it("does not compare a mileage that goes down, or that is missing", () => {
  const flagged = {
    ...SAMPLE_AUDIT,
    verification: { ...SAMPLE_AUDIT.verification, clockingDetected: true },
  };
  expect(mileageForAge(flagged, similar)).toMatchObject({ own: null });
  expect(mileageForAge(flagged, similar).sentence).toContain("its own readings go down");
  for (const change of [{ odometerAvailable: false }, { odometerMiles: 0 }]) {
    expect(mileageForAge(withLast(change), similar)).toMatchObject({ own: null });
  }
});

// The words and the zones are as the API sends them: DvsaMotContracts.cs chooses the zone.
it.each([
  ["Nearside front brake disc worn", "front_left_brake", "brakes"],
  ["Nearside front track rod end ball joint has slight play", "front_left_suspension", "steering"],
  ["Steering rack gaiter damaged", "suspension", "steering"],
  ["Offside front constant velocity boot split", "front_right_suspension", "shafts"],
  ["Offside front coil spring broken", "front_right_suspension", "suspension"],
  ["Exhaust has a major leak of exhaust gases", "exhaust_emissions", "leaks"],
  ["Engine MIL illuminated indicating a malfunction", "engine_bay", "leaks"],
  ["Driver's seat belt frayed", "general", "belts"],
  ["Nearside rear tyre worn close to legal limit", "rear_left_tyre", "tyres"],
  ["Offside front wheel slightly distorted", "front_right_tyre", null],
  ["Windscreen has damage", "windscreen", "view"],
  ["Child seat fitted", "general", null],
  [
    "Vehicle structure corroded to the extent that steering or braking is likely to be adversely affected",
    "general",
    "body",
  ],
  [
    "Nearside rear sill corroded within 30cm of a seat belt anchorage",
    "chassis_underbody",
    "belts",
  ],
])("puts %s under the part that DVSA counts it in", (text, zone, part) => {
  const defects = [{ text, zone, severity: "ADVISORY", note: null }];
  expect([...partsOnLastMot(withLast({ defects }))]).toEqual(part ? [part] : []);
});

it("counts a fail and a pass on one day as one MOT", () => {
  const latest = SAMPLE_AUDIT.motHistory.at(-1)!;
  const fail = {
    ...latest,
    result: "FAILED",
    defects: [
      { text: "Brake pads below limit", zone: "front_brakes", severity: "MAJOR", note: null },
    ],
  };
  const audit = { ...SAMPLE_AUDIT, motHistory: [fail, latest] };
  expect([...partsOnLastMot(audit)]).toEqual(["brakes"]);
});

it("writes the make once", () => {
  const named = (make: string, model: string) => wholeName(make, { model } as SimilarCars);
  expect(named("FORD", "FIESTA")).toBe("Ford Fiesta");
  expect(named("MINI", "MINI")).toBe("Mini");
  expect(named("MAZDA", "MAZDA 3")).toBe("Mazda 3");
});
