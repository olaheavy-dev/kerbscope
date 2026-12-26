import { expect, it } from "vitest";

import { glances } from "@/components/chat/glance";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const TODAY = "2026-12-26";
const test = (completedDate: string, odometerMiles: number, more = {}) => ({
  testNumber: completedDate,
  completedDate,
  result: "PASSED",
  odometerMiles,
  odometerAvailable: true,
  odometerUnit: "mi",
  expiryDate: "2027-03-13",
  defects: [],
  ...more,
});
const car = (more: object = {}, vehicle: object = {}, verification: object = {}) =>
  ({
    vehicle: { motStatus: "Valid", motExpiryDate: "2027-03-13", ...vehicle },
    motHistory: [test("2025-03-14", 40_000), test("2026-03-14", 50_000)],
    motHistoryRead: true,
    recall: "Unknown",
    verification: {
      clockingDetected: false,
      clockingFlags: [],
      ulezStatus: "Compliant",
      ulezReason: "",
      averageAnnualMiles: 10_000,
      ...verification,
    },
    provenance: { vehicleSource: "live-production", motSource: "live-production" },
    ...more,
  }) as unknown as VehicleAuditResponse;

it("ticks only what a record says", () => {
  const { mot, mileage, recall, ulez } = glances(car(), TODAY);
  expect(mot).toEqual({ label: "MOT valid until", value: "13 March 2027", mark: "good" });
  expect(mileage).toMatchObject({ value: "50,000 miles", mark: "good" });
  expect(recall).toMatchObject({ value: "DVSA does not say", mark: "unsure" });
  expect(ulez).toMatchObject({ value: "Meets the standard", mark: "good", isSure: true });
});

it.each([
  ["a fail", { motHistory: [test("2026-10-09", 50_000, { result: "FAILED", expiryDate: null })] }],
  ["no history", { motHistory: [], motHistoryRead: false }],
])("never says that the MOT is valid until a date after %s", (_, more) => {
  const { mot } = glances(car(more, { motStatus: "Not valid", motExpiryDate: null }), TODAY);
  expect(mot.label).toBe("MOT");
  expect(mot.mark).not.toBe("good");
});

it("gives a drop, a recall and a charge the stop sign, and an estimate a dash", () => {
  const bad = glances(
    car({ recall: "Outstanding" }, {}, { clockingDetected: true, ulezStatus: "NotCompliant" }),
    TODAY,
  );
  expect(bad.recall).toMatchObject({ value: "Yes, on DVSA's record", mark: "bad" });
  expect(bad.mileage).toMatchObject({ label: "Mileage, after a drop", mark: "bad" });
  expect(bad.ulez).toMatchObject({
    value: "You pay to drive there",
    mark: "bad",
    isSure: true,
  });
  const guess = glances(car({}, {}, { ulezStatus: "ProbablyCompliant" }), TODAY);
  expect(guess.ulez).toMatchObject({ mark: "unsure", isSure: false });
});

it("does not call one reading a check of the mileage", () => {
  const { mileage } = glances(car({ motHistory: [test("2026-03-14", 50_000)] }), TODAY);
  expect(mileage).toMatchObject({ label: "Mileage at the last MOT", mark: "unsure" });
});

it("gives a fail the stop sign, even while DVLA still says that an MOT is valid", () => {
  const failed = test("2026-10-09", 50_000, { result: "FAILED", expiryDate: null });
  const { mot } = glances(car({ motHistory: [test("2026-03-14", 40_000), failed] }), TODAY);
  expect(mot).toMatchObject({ label: "MOT", value: "The latest MOT was a fail", mark: "bad" });
});

it("never gives an older reading as the one from the last MOT", () => {
  const unread = test("2026-03-14", 0, { odometerAvailable: false });
  const { mileage } = glances(car({ motHistory: [test("2024-03-14", 40_000), unread] }), TODAY);
  expect(mileage).toEqual({
    label: "Last mileage on record",
    value: "40,000 miles",
    mark: "unsure",
  });
});
