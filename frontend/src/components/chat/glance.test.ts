import { describe, expect, it } from "vitest";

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
  expect(recall).toMatchObject({
    label: "Outstanding recall",
    value: "Not stated by DVSA",
    mark: "unsure",
  });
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
    value: "Daily charge applies",
    mark: "bad",
    isSure: true,
  });
  const guess = glances(car({}, {}, { ulezStatus: "ProbablyCompliant" }), TODAY);
  expect(guess.ulez).toMatchObject({ mark: "unsure", isSure: false });
  const charge = glances(car({}, {}, { ulezStatus: "ProbablyNotCompliant" }), TODAY);
  expect(charge.ulez).toMatchObject({ value: "Daily charge probably applies", mark: "unsure" });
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

it("does not say MOT twice when it is not valid", () => {
  const old = test("2025-03-14", 50_000, { expiryDate: "2026-03-13" });
  const { mot } = glances(car({ motHistory: [old] }, { motStatus: "Not valid" }), TODAY);
  expect(mot).toEqual({ label: "MOT", value: "Not valid", mark: "bad" });
});

describe("a car that is too new for an MOT", () => {
  const NEW = {
    motStatus: "No details held by DVLA",
    motExpiryDate: null,
    monthOfFirstRegistration: "2025-06",
    typeApproval: "M1",
  };
  const tile = (vehicle: object = {}, more: object = {}) =>
    glances(car({ motHistory: [], ...more }, { ...NEW, ...vehicle }), TODAY).mot;

  it("shows when the first MOT is due", () => {
    expect(tile()).toEqual({ label: "First MOT due", value: "June 2028", mark: "unsure" });
    expect(tile({}, { motTestDueDate: "2028-06-15" }).value).toBe("15 June 2028");
  });

  it.each([
    ["it is a van", { typeApproval: "N1" }, {}],
    ["there is no month", { monthOfFirstRegistration: null }, {}],
    ["the date has passed", {}, { motTestDueDate: "2026-06-15" }],
    ["the history was not read", {}, { motHistoryRead: false }],
  ])("gives no date when %s", (_, vehicle, more) => {
    expect(tile(vehicle, more)).toEqual({
      label: "MOT",
      value: "Status not known",
      mark: "unsure",
    });
  });
});
