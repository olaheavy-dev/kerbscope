import { describe, expect, it } from "vitest";
import { resolveMileageStatus, resolveUlezStatus, wasMotHistoryRead } from "./checks";

const reading = { odometerAvailable: true };

describe("resolveUlezStatus", () => {
  it.each([
    ["Compliant", true, "compliant"],
    ["NotCompliant", false, "non_compliant"],
    ["Unknown", false, "unknown"],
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
    motHistory: Array.from({ length: readings }, () => reading),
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

  it("does not claim an empty history was read when the API did not say", () => {
    expect(resolveMileageStatus(audit(0))).toBe("not_checked");
    expect(wasMotHistoryRead(audit(2))).toBe(true);
  });
});
