import { describe, expect, it } from "vitest";
import type { MotDefect, MotTestRecord } from "@/lib/vehicles/auditClient";
import { latestFaults, failsBeforePass, withoutRuleNumber } from "@/lib/vehicles/faults";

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

describe("withoutRuleNumber", () => {
  // Real DVSA wording.
  it.each([
    [
      "Nearside Headlamp not working on dipped beam (4.1.1 (a) (ii))",
      "Nearside Headlamp not working on dipped beam",
    ],
    [
      "Nearside Headlamp aim too high and too far to the right. (1.8)",
      "Nearside Headlamp aim too high and too far to the right.",
    ],
    [
      "Windscreen has a sticker within zone 'A' sat.nav. (8.3.1b)",
      "Windscreen has a sticker within zone 'A' sat.nav.",
    ],
    ["Brake pad(s) wearing thin rears (1.1.13 (a) (ii))", "Brake pad(s) wearing thin rears"],
    [
      "Tyre tread depth below requirements of 1.6mm (5.2.3 (e))",
      "Tyre tread depth below requirements of 1.6mm",
    ],
    ["Tyre worn (1.6mm)", "Tyre worn (1.6mm)"],
    ["Tyre worn (1.6m)", "Tyre worn (1.6m)"],
    ["Front tyre tread low (2.5)", "Front tyre tread low (2.5)"],
    ["Oil leak (engine)", "Oil leak (engine)"],
    ["Coolant leak", "Coolant leak"],
    ["(4.1.1)", "(4.1.1)"],
  ])("%s", (text, plain) => {
    expect(withoutRuleNumber(text)).toBe(plain);
  });
});

describe("failsBeforePass", () => {
  const day = "2026-09-08";
  const tyre = { text: "Rear tyre worn (5.2.3 (e))", severity: "MAJOR", zone: "rear_tyres" };
  const prs = { text: "Lamp aim too high", severity: "PRS", zone: "front_lights" };
  const note = {
    text: "Undertray fitted",
    severity: "ADVISORY",
    zone: "general",
    note: "PartNotSeen",
  } as const;

  it("lists only the faults that the later pass leaves out, once", () => {
    const failed = mot(day, [tyre, BRAKE, prs, note], "FAILED");
    expect(failsBeforePass([failed, failed, mot(day, [BRAKE])])).toEqual({
      sentence: "It failed its MOT on 8 September 2026, then passed a retest that day.",
      dates: [day],
      tests: 2,
      isSameDay: true,
      items: [{ ...tyre, completedDate: day }],
    });
  });

  it("counts every fail since the last pass on an earlier day, however long ago, with its date", () => {
    const found = failsBeforePass([
      mot("2025-09-01", [BRAKE]),
      mot("2026-06-01", [tyre, BRAKE], "FAILED"),
      mot("2026-09-06", [], "ABANDONED"),
      mot("2026-09-06", [tyre], "FAILED"),
      mot(day, []),
    ]);
    expect(found).toEqual({
      sentence:
        "It failed its MOT on 1 June 2026 and 6 September 2026, then passed on 8 September 2026.",
      dates: ["2026-06-01", "2026-09-06"],
      tests: 2,
      isSameDay: false,
      items: [
        { ...tyre, completedDate: "2026-09-06" },
        { ...BRAKE, completedDate: "2026-06-01" },
      ],
    });
  });

  it("does not say that the pass leaves out a fault that differs only in its rule number", () => {
    const pass = { ...tyre, text: "Rear tyre worn (5.2.3 (d))", severity: "ADVISORY" };
    expect(failsBeforePass([mot(day, [tyre], "FAILED"), mot(day, [pass])])!.items).toEqual([]);
  });

  it.each([
    [
      "a fail before an earlier pass",
      [mot("2025-09-01", [tyre], "FAILED"), mot("2025-09-02", []), mot(day, [])],
    ],
    ["two passes", [mot(day, [tyre]), mot(day, [])]],
    ["a fail as the latest test", [mot(day, []), mot(day, [tyre], "FAILED")]],
    ["no tests", []],
  ])("is null for %s", (_, history) => {
    expect(failsBeforePass(history)).toBeNull();
  });
});

describe("latestFaults", () => {
  it("leaves out the tester's notes and still numbers the faults from 1", () => {
    const note = {
      text: "Undertray fitted",
      severity: "ADVISORY",
      zone: "general",
      note: "PartNotSeen",
    } as const;
    const faults = latestFaults([mot("2026-03-14", [note, BRAKE])]);
    expect(faults.map(({ number, text }) => [number, text])).toEqual([
      [1, "Front brake disc worn"],
    ]);
  });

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

  it("asks for proof of a repair, and for a pass after a serious fault, without guessing the part", () => {
    expect(only(BRAKE).question).toBe(
      "Has this been checked or put right since 14 March 2026? Can I see the bill?",
    );
    expect(
      only({ text: "Offside front wheel nut missing", severity: "MAJOR", zone: "front_right_tyre" })
        .question,
    ).toBe(
      "Has this been put right since 14 March 2026, and has the car passed an MOT since? Can I see the bill?",
    );
  });

  it.each([
    [
      "Offside front tyre worn",
      "front_right_tyre",
      "Front right, as you sit in the car facing forwards.",
    ],
    [
      "Nearside rear coil spring corroded",
      "rear_left_suspension",
      "Rear left, as you sit in the car facing forwards.",
    ],
    [
      "Nearside sill corroded",
      "chassis_underbody",
      "The left side, as you sit in the car facing forwards.",
    ],
    [
      "Nearside Exhaust rear silencer leaking",
      "exhaust_emissions",
      "Rear left, as you sit in the car facing forwards.",
    ],
    [
      "Nearside Exhaust mountings perished front and rear",
      "exhaust_emissions",
      "The left side, as you sit in the car facing forwards.",
    ],
    ["Front brake pads wearing thin both", "front_brakes", null],
    ["Front brake disc worn", "front_brakes", null],
    [
      "Nearside rear view mirror glass cracked",
      "mirrors",
      "The left side, as you sit in the car facing forwards.",
    ],
    ["Rear view mirror insecure", "mirrors", null],
    ["Headlamps set for left hand drive", "front_lights", null],
    ["Headlamps set for right-hand drive", "front_lights", null],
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
