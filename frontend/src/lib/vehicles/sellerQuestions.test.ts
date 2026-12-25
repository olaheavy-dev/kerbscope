import { expect, it } from "vitest";
import type { MotDefect, MotTestRecord } from "./auditClient";
import { sellerQuestions } from "./sellerQuestions";

const ALWAYS = [
  "Is any finance still owed on the car?",
  "Can I see the logbook (V5C) and the bills for any work?",
];
const item = (text: string, severity: string, extra = {}): MotDefect => ({
  text,
  severity,
  zone: "general",
  ...extra,
});
const mot = (defects: MotDefect[], result = "PASSED"): MotTestRecord => ({
  testNumber: result,
  completedDate: "2026-03-14",
  result,
  odometerMiles: 1,
  defects,
  expiryDate: null,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
});
const ask = (motHistory: MotTestRecord[], clockingDetected = false) =>
  sellerQuestions({ motHistory, verification: { clockingDetected } });

it("always asks about finance and the papers", () => {
  expect(ask([])).toEqual(ALWAYS);
  expect(ask([mot([])])).toEqual(ALWAYS);
});

it("puts the mileage first, then serious faults, then the rest", () => {
  const defects = [
    item("Tyre worn (5.2.3 (e))", "ADVISORY"),
    item("Brake pipe leaking.", "DANGEROUS"),
    item("Oil leak", "MINOR"),
    item("Lamp aim", "PRS"),
    item("Undertray fitted", "ADVISORY", { note: "PartNotSeen" }),
  ];
  expect(ask([mot(defects, "FAILED")], true)).toEqual([
    "Why did the mileage go down between two MOT tests?",
    "The MOT on 14 March 2026 recorded: Brake pipe leaking. Has this been put right, and has the car passed an MOT since?",
    "The MOT on 14 March 2026 recorded: Tyre worn; Oil leak. Have these been checked or put right?",
    ...ALWAYS,
  ]);
});

it("asks what was done between a fail and a pass on the same day", () => {
  expect(ask([mot([item("Lamp out", "MAJOR")], "FAILED"), mot([])])[0]).toBe(
    "What was done to the car between the failed MOT and the pass on 14 March 2026?",
  );
});
