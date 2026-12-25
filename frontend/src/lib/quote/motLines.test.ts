import { describe, expect, it } from "vitest";

import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { latestFaults } from "@/lib/vehicles/faults";

import { compareWithMot, lastMotFaults } from "./motLines";

const test = (over: Partial<MotTestRecord> = {}): MotTestRecord =>
  ({
    testNumber: "1",
    completedDate: "2026-03-14",
    result: "PASSED",
    odometerMiles: 1,
    defects: [],
    ...over,
  }) as MotTestRecord;
const defect = (text: string, zone = "general", severity = "ADVISORY") =>
  ({ text, zone, severity }) as MotTestRecord["defects"][number];
const kindOf = (line: string, fault: string, zone?: string) =>
  compareWithMot([line], latestFaults([test({ defects: [defect(fault, zone)] })])).lines[0]!.kind;

const DISCS = "Nearside and offside front brake disc worn, pitted or scored";
const ARM = "Nearside front suspension arm pin or bush worn";
const TYRE = "Offside rear tyre worn close to legal limit (5.2.3 (e))";

describe("one line against one fault", () => {
  it.each([
    ["Front brake discs and pads", DISCS],
    ["Front and rear discs", DISCS],
    ["Replace N/S/F lower suspension arm", ARM],
    ["Front wishbones x2", ARM],
    ["Rear tyres", TYRE],
    ["Offside rear tyre", TYRE],
    ["4 new tyres, all four", TYRE],
    ["Handbrake adjustment", "Parking brake efficiency only just meets requirements"],
    ["Offside front strut", "Offside front shock absorber leaking"],
    ["New windscreen", "Windscreen damaged but not adversely affecting vision"],
    ["Brake light bulb, nearside", "Nearside stop lamp not working"],
  ])("%s is recorded: %s", (line, fault) => expect(kindOf(line, fault)).toBe("matched"));

  it.each([
    // The end or the side is missing on one of them.
    ["Brake discs", DISCS],
    ["Rear tyre", TYRE],
    ["Tyres", TYRE],
    ["Front brake discs", "Brake disc worn"],
    ["Offside front suspension arm", "Front suspension arm worn"],
    // Only the area is named.
    ["Front brake repair", DISCS],
    ["Front brake pads", "Offside front brake lining worn"],
    ["Front brake pads", "Front brakes imbalanced"],
    ["Welding", "Offside sill corroded"],
  ])("%s is unclear: %s", (line, fault) => expect(kindOf(line, fault)).toBe("unclear"));

  it.each([
    ["Rear brake discs", DISCS],
    ["Front brake pads", DISCS],
    ["Nearside rear tyre", TYRE],
    ["Offside front suspension arm", ARM],
    ["Wiper arm", ARM],
    ["Brake light bulb", DISCS],
    ["Welding", "Nearside front brake pipe corroded"],
    ["Number plate", "Registration plate lamp not working"],
  ])("%s is not recorded: %s", (line, fault) => expect(kindOf(line, fault)).toBe("none"));

  it.each(["", "Labour", "MOT", "Parts and fitting", "Misc"])("cannot read “%s”", (line) =>
    expect(kindOf(line, DISCS)).toBe("unread"),
  );
});

it("lists what is recorded but is not on the quote", () => {
  const faults = latestFaults([test({ defects: [defect(DISCS), defect(ARM), defect(TYRE)] })]);
  const { lines, notOnQuote } = compareWithMot(["Front discs", "Rear tyre"], faults);
  expect(lines.map(({ kind }) => kind)).toEqual(["matched", "unclear"]);
  expect(notOnQuote.map(({ number }) => number)).toEqual([2]);
});

it("keeps what a failed test found when the car passed a retest that day", () => {
  const history = [
    test({ result: "FAILED", defects: [defect(TYRE, "rear_right_tyre", "MAJOR")] }),
    test({ testNumber: "2" }),
  ];
  expect(lastMotFaults(history).map(({ text }) => text)).toEqual([
    "Offside rear tyre worn close to legal limit",
  ]);
  expect(lastMotFaults([])).toEqual([]);
});
