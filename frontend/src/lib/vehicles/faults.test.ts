import { describe, expect, it } from "vitest";
import type { MotDefect, MotTestRecord } from "@/lib/vehicles/auditClient";
import { latestFaults } from "@/lib/vehicles/faults";

const BRAKE = { text: "Front brake disc worn", severity: "ADVISORY", zone: "front_brakes" };

function mot(completedDate: string, defects: MotDefect[], result = "PASSED"): MotTestRecord {
  return {
    testNumber: `t-${completedDate}`,
    completedDate,
    result,
    odometerMiles: 40_000,
    defects,
    expiryDate: null,
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  };
}

const only = (defect: MotDefect) => latestFaults([mot("2026-03-14", [defect])])[0]!;

describe("latestFaults", () => {
  it("lists only the latest test, numbered in the tester's order", () => {
    const faults = latestFaults([
      mot("2025-03-11", [{ ...BRAKE, text: "Old fault" }]),
      mot("2026-03-14", [BRAKE, { ...BRAKE, text: "Rear tyre worn", zone: "rear_tyres" }]),
    ]);
    expect(faults.map(({ number, text }) => [number, text])).toEqual([
      [1, "Front brake disc worn"],
      [2, "Rear tyre worn"],
    ]);
  });

  it("is empty with no tests, and with a latest test that found nothing", () => {
    expect(latestFaults([])).toEqual([]);
    expect(latestFaults([mot("2025-03-11", [BRAKE]), mot("2026-03-14", [])])).toEqual([]);
  });

  it.each([
    ["DANGEROUS", "Dangerous", /must be repaired before anyone drives it/],
    ["MAJOR", "Major", /might not be allowed to drive it/],
    ["FAIL", "Fail", /might not be allowed to drive it/],
    ["MINOR", "Minor", /watch, or to fix in the future/],
    ["ADVISORY", "Advisory", /watch, or to fix in the future/],
    ["PRS", "Fixed during the test", /put right at the test station/],
    ["USER ENTERED", "Not graded", /does not say how serious/],
  ])("explains %s", (severity, label, meaning) => {
    const fault = only({ ...BRAKE, severity });
    expect(fault.label).toBe(label);
    expect(fault.meaning).toMatch(meaning);
  });

  it("asks for proof of a repair, and for a pass after a serious fault", () => {
    expect(only(BRAKE).question).toBe(
      "Have the brakes been checked or repaired since 14 March 2026? Can I see the bill?",
    );
    expect(only({ ...BRAKE, severity: "DANGEROUS" }).question).toBe(
      "Have the brakes been repaired since 14 March 2026, and has the car passed an MOT since? Can I see the bill?",
    );
    expect(only({ ...BRAKE, zone: "windscreen" }).question).toMatch(/^Has the windscreen been/);
    expect(only({ ...BRAKE, zone: "general" }).question).toMatch(/^Has this been/);
    expect(only({ ...BRAKE, zone: "something_new" }).question).toMatch(/^Has this been/);
  });

  it("asks whether tyres were replaced, not repaired", () => {
    expect(only({ ...BRAKE, zone: "rear_tyres" }).question).toMatch(/checked or replaced since/);
    expect(only({ ...BRAKE, zone: "rear_tyres", severity: "MAJOR" }).question).toMatch(
      /^Have the tyres been replaced since/,
    );
  });

  it.each([
    ["Offside front tyre worn", "front_right_tyre", "Front right, as you sit in the car."],
    [
      "Nearside rear coil spring corroded",
      "rear_left_suspension",
      "Rear left, as you sit in the car.",
    ],
    ["Nearside sill corroded", "chassis_underbody", "The left side, as you sit in the car."],
    ["Front brake pads wearing thin both", "front_brakes", null],
    ["Front brake disc worn", "front_brakes", null],
    ["Exhaust leaking", "exhaust_emissions", null],
  ])("says where it is in everyday words: %s", (text, zone, where) => {
    expect(only({ text, zone, severity: "ADVISORY" }).where).toBe(where);
  });

  it("asks nothing about an item that was fixed during the test", () => {
    expect(only({ ...BRAKE, severity: "PRS" }).question).toBeNull();
  });

  it("says when the same words were recorded before, once for each day, newest first", () => {
    const faults = latestFaults([
      mot("2023-03-01", [{ ...BRAKE, text: "Front brake disc worn." }]),
      mot("2024-03-02", [{ ...BRAKE, text: "Rear brake disc worn" }]),
      mot("2025-03-11", [BRAKE], "FAILED"),
      mot("2025-03-11", [{ ...BRAKE, text: "FRONT BRAKE  DISC WORN" }]),
      mot("2026-03-14", [BRAKE]),
    ]);
    expect(faults[0]!.seenBefore).toEqual(["2025-03-11", "2023-03-01"]);
  });

  it("does not count another test on the same day as seen before", () => {
    const faults = latestFaults([
      mot("2026-03-14", [BRAKE], "FAILED"),
      mot("2026-03-14", [BRAKE], "PASSED"),
    ]);
    expect(faults).toHaveLength(1);
    expect(faults[0]!.seenBefore).toEqual([]);
  });
});
