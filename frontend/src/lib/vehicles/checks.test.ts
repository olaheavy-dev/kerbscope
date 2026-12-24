import { describe, expect, it } from "vitest";
import {
  motProblem,
  resolveCheckSummary,
  resolveMileageStatus,
  resolveUlezStatus,
  todayInUk,
  wasMotHistoryRead,
} from "./checks";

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

const TODAY = "2026-12-24";

describe("todayInUk", () => {
  it("uses the UK date, not the UTC one, in summer", () => {
    expect(todayInUk(new Date("2026-07-01T23:30:00Z"))).toBe("2026-07-02");
    expect(todayInUk(new Date("2026-12-24T12:00:00Z"))).toBe(TODAY);
  });
});

describe("resolveCheckSummary", () => {
  const test = (result = "PASSED", severities: string[] = [], completedDate = "2026-03-14") => ({
    completedDate,
    result,
    odometerAvailable: true,
    expiryDate: result === "PASSED" ? `${Number(completedDate.slice(0, 4)) + 1}-03-13` : null,
    defects: severities.map((severity, index) => ({ severity, text: `Fault ${index + 1}.` })),
  });
  const audit = (change: {
    motStatus?: string;
    taxStatus?: string;
    motExpiryDate?: string | null;
    taxDueDate?: string | null;
    motHistory?: ReturnType<typeof test>[];
    motHistoryRead?: boolean;
    ulezStatus?: "Compliant" | "NotCompliant" | "Unknown";
    clockingDetected?: boolean;
  }) => ({
    vehicle: {
      motStatus: change.motStatus ?? "Valid",
      taxStatus: change.taxStatus ?? "Taxed",
      motExpiryDate: change.motExpiryDate ?? null,
      taxDueDate: change.taxDueDate ?? null,
    },
    motHistory: change.motHistory ?? [test("PASSED", [], "2025-03-14"), test()],
    motHistoryRead: change.motHistoryRead ?? true,
    verification: {
      ulezStatus: change.ulezStatus ?? ("Compliant" as const),
      ulezCompliant: true,
      clockingDetected: change.clockingDetected ?? false,
    },
  });
  const older = test("PASSED", [], "2025-03-14");
  const summarise = (change: Parameters<typeof audit>[0]) =>
    resolveCheckSummary(audit(change), TODAY);

  it("does not trust the word Valid once the expiry date has passed", () => {
    const stale = [test("PASSED", [], "2024-03-14"), older];
    expect(summarise({ motExpiryDate: "2026-12-23", motHistory: stale })).toEqual({
      tone: "warning",
      reasons: ["The MOT ran out on 2026-12-23."],
    });
    expect(summarise({ motExpiryDate: TODAY, motHistory: stale }).tone).toBe("clear");
    // Only DVSA has the new test, so the older DVLA date does not count.
    expect(summarise({ motExpiryDate: "2026-03-13" }).tone).toBe("clear");
  });

  it.each(["Not valid", "Expired"])(
    "says when DVLA's %s disagrees with a newer DVSA pass, instead of calling the MOT invalid",
    (motStatus) => {
      const renewed = [older, test("PASSED", [], "2026-12-24")];
      expect(summarise({ motStatus, motExpiryDate: "2026-12-22", motHistory: renewed })).toEqual({
        tone: "attention",
        reasons: [
          "DVLA says the MOT is not valid, but DVSA has a pass on 2026-12-24 that lasts until 2027-03-13. DVLA's record may be behind.",
        ],
      });
      expect(motProblem(audit({ motStatus, motHistory: renewed }), TODAY)).toBeNull();
    },
  );

  it("still calls the MOT invalid when the DVSA pass has run out or the latest test failed", () => {
    const ranOut = [test("PASSED", [], "2025-03-14")];
    const failed = [test("PASSED", [], "2025-03-14"), test("FAILED")];
    for (const motHistory of [ranOut, failed]) {
      expect(motProblem(audit({ motStatus: "Not valid", motHistory }), TODAY)).toBe(
        "The MOT is not valid.",
      );
    }
  });

  it("uses a current DVSA pass when DVLA has no MOT status", () => {
    expect(summarise({ motStatus: "No details held by DVLA" }).tone).toBe("clear");
  });

  it("asks for a second look when the tax date has passed", () => {
    expect(summarise({ taxDueDate: "2026-12-01" })).toEqual({
      tone: "attention",
      reasons: ["The tax was due on 2026-12-01. Check that it was paid."],
    });
  });

  it("names the first faults and counts the rest", () => {
    const faults = test(
      "PASSED",
      Array.from({ length: 5 }, () => "ADVISORY"),
    );
    expect(summarise({ motHistory: [older, faults] }).reasons).toEqual([
      "The latest MOT (2026-03-14) recorded 5 items: Fault 1; Fault 2; Fault 3; and 2 more.",
    ]);
  });

  it("is clear only when every check ran and found nothing", () => {
    expect(summarise({})).toEqual({ tone: "clear", reasons: [] });
  });

  it.each([
    [
      "an MOT that is not valid",
      { motStatus: "Not valid", motHistory: [older, older] },
      /MOT is not valid/,
    ],
    ["an untaxed car", { taxStatus: "Untaxed" }, /not taxed/],
    ["a car not taxed for the road", { taxStatus: "Not Taxed for on Road Use" }, /not taxed/],
    ["a failed latest MOT", { motHistory: [older, test("FAILED")] }, /2026-03-14.*fail/],
    ["a major item", { motHistory: [older, test("FAILED", ["MAJOR"])] }, /1 item/],
    ["a dangerous item", { motHistory: [older, test("PASSED", ["DANGEROUS"])] }, /1 item/],
  ])("warns about %s", (_, change, reason) => {
    const summary = summarise(change);
    expect(summary.tone).toBe("warning");
    expect(summary.reasons.join(" ")).toMatch(reason);
  });

  it.each([
    ["mileage that went down", { clockingDetected: true }],
    ["a car that fails ULEZ", { ulezStatus: "NotCompliant" as const }],
  ])("still warns about %s", (_, change) => {
    expect(summarise(change).tone).toBe("warning");
  });

  it.each([
    ["advisories", { motHistory: [older, test("PASSED", ["ADVISORY", "MINOR"])] }, /2 items/],
    ["a car declared off the road", { taxStatus: "SORN" }, /off the road/],
  ])("asks for attention to %s", (_, change, reason) => {
    const summary = summarise(change);
    expect(summary.tone).toBe("attention");
    expect(summary.reasons.join(" ")).toMatch(reason);
  });

  it.each([
    [
      "the MOT status is unknown",
      { motStatus: "Unknown", motHistory: [older, { ...test(), expiryDate: null }] },
    ],
    ["the tax status is unknown", { taxStatus: "Unknown" }],
    ["the MOT history was not read", { motHistory: [], motHistoryRead: false }],
    ["the latest result is not recorded", { motHistory: [older, test("UNKNOWN")] }],
    ["ULEZ is unknown", { ulezStatus: "Unknown" as const }],
  ])("stays neutral when %s", (_, change) => {
    expect(summarise(change).tone).toBe("neutral");
  });

  it("does not count items from an older test, or items fixed at the test station", () => {
    const history = [test("FAILED", ["MAJOR"], "2025-03-14"), test("PASSED", ["PRS"])];
    expect(summarise({ motHistory: history }).tone).toBe("clear");
  });
});
