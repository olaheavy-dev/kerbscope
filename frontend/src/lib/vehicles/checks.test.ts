import { describe, expect, it } from "vitest";
import {
  mileageGap,
  resolveMileageStatus,
  resolveUlezStatus,
  todayInUk,
  wasMotHistoryRead,
} from "./checks";

const reading = (completedDate: string, odometerAvailable = true) => ({
  completedDate,
  odometerAvailable,
});

describe("resolveUlezStatus", () => {
  it.each([
    ["Compliant", true, "compliant"],
    ["NotCompliant", false, "non_compliant"],
    ["Unknown", false, "unknown"],
    ["ProbablyCompliant", false, "probably_compliant"],
    ["ProbablyNotCompliant", false, "probably_non_compliant"],
  ] as const)("reads the %s status from the API", (ulezStatus, ulezCompliant, expected) => {
    expect(resolveUlezStatus({ ulezStatus, ulezCompliant })).toBe(expected);
  });

  it("never calls a missing status a failure", () => {
    expect(resolveUlezStatus({ ulezCompliant: true })).toBe("compliant");
    expect(resolveUlezStatus({ ulezCompliant: false })).toBe("unknown");
  });
});

describe("resolveMileageStatus", () => {
  const audit = (readings: number, motHistoryRead?: boolean, clockingDetected = false) => ({
    motHistory: Array.from({ length: readings }, (_, index) => reading(`${2020 + index}-03-14`)),
    motHistoryRead,
    verification: { clockingDetected },
  });

  it.each([
    [audit(2, true), "no_drop"],
    [audit(1, true), "not_enough"],
    [audit(0, true), "not_enough"],
    [audit(0, false), "not_checked"],
    [audit(2, true, true), "flagged"],
  ])("says what was checked", (input, expected) => {
    expect(resolveMileageStatus(input)).toBe(expected);
  });

  it.each([
    ["two yearly tests", [reading("2025-03-14"), reading("2026-02-10")], null],
    ["a test and its retest", [reading("2026-03-14"), reading("2026-03-14")], "too_close"],
    ["329 days", [reading("2025-03-14"), reading("2026-02-06")], "too_close"],
    ["330 days", [reading("2025-03-14"), reading("2026-02-07")], null],
    [
      "no reading at the newest test",
      [reading("2023-03-14"), reading("2024-03-14"), reading("2026-03-14", false)],
      "newest_missing",
    ],
    [
      "a failed test with no reading, then a retest that day with one",
      [reading("2025-03-14"), reading("2026-03-14", false), reading("2026-03-14")],
      null,
    ],
    ["no reading at all", [reading("2026-03-14", false)], "too_few"],
  ] as const)("knows if the readings can be compared: %s", (_, motHistory, gap) => {
    expect(mileageGap({ motHistory })).toBe(gap);
    const status = { motHistory, motHistoryRead: true, verification: { clockingDetected: false } };
    expect(resolveMileageStatus(status)).toBe(gap ? "not_enough" : "no_drop");
  });

  it("does not claim an empty history was read when the API did not say", () => {
    expect(resolveMileageStatus(audit(0))).toBe("not_checked");
    expect(wasMotHistoryRead(audit(2))).toBe(true);
  });
});

const TODAY = "2026-12-24";

describe("todayInUk", () => {
  it("uses the UK date, not the UTC one, in summer", () => {
    expect(todayInUk(new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(todayInUk(new Date("2026-12-24T12:00:00Z"))).toBe(TODAY);
  });
});
