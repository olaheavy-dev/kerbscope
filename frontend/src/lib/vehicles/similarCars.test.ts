import { expect, it } from "vitest";

import type { SimilarCars, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  failedHeadline,
  isSimilarQuestion,
  mileageForAge,
  partsOnLastMot,
  percent,
  readySimilarCars,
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
])("leaves %s to the assistant", (text) => expect(isSimilarQuestion(text)).toBe(false));

it.each([
  [50, 1000, "Fewer than 1 in 10 failed at first"],
  [100, 1000, "About 1 in 10 failed at first"],
  [340, 1000, "About 1 in 3 failed at first"],
  [416, 1000, "About 2 in 5 failed at first"],
  [500, 1000, "About 1 in 2 failed at first"],
  [900, 1000, "More than 3 in 4 failed at first"],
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
  expect(mileageForAge(withLast({ odometerAvailable: false }), similar)).toMatchObject({
    own: null,
  });
});

it("labels only the parts that this car's last MOT names", () => {
  const defect = (text: string, zone: string) => ({ text, zone, severity: "ADVISORY", note: null });
  const parts = partsOnLastMot(
    withLast({
      defects: [
        defect("Brake disc worn", "front_brakes"),
        defect("Road wheel slightly distorted", "tyres"),
        defect("Steering rack gaiter damaged", "general"),
        defect("Oil leak, not excessive", "engine_bay"),
      ],
    }),
  );
  expect([...parts].sort()).toEqual(["brakes", "steering"]);
});
