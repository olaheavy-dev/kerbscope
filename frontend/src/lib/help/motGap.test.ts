import { describe, expect, it } from "vitest";

import { motGap } from "@/lib/help/motGap";

const TODAY = "2026-12-28";
type Audit = Parameters<typeof motGap>[0];
const car = (
  change: {
    tests?: number;
    read?: boolean;
    source?: string;
    registered?: string | null;
    made?: number | null;
  } = {},
): Audit => ({
  motHistory: Array.from({ length: change.tests ?? 0 }) as Audit["motHistory"],
  motHistoryRead: change.read ?? true,
  provenance: { motSource: change.source ?? "live" },
  vehicle: {
    monthOfFirstRegistration: change.registered === undefined ? "2017-03" : change.registered,
    yearOfManufacture: change.made === undefined ? 2017 : change.made,
  },
});

describe("what is missing from a car's MOT history", () => {
  it.each([
    ["a history with tests", car({ tests: 2 }), "none"],
    ["DVSA did not answer", car({ read: false, source: "unavailable" }), "no-answer"],
    ["DVSA was not asked", car({ read: false, source: "unconfigured" }), "no-answer"],
    ["an old car with an empty history", car(), "missing-test"],
    ["an old car that DVSA has no record of", car({ read: false }), "missing-test"],
    ["a car over four years old", car({ registered: "2022-11" }), "missing-test"],
    ["a car in the month of its fourth year", car({ registered: "2022-12" }), "none"],
    ["a car of three years, which may be tested at four", car({ registered: "2023-06" }), "none"],
    ["a new car", car({ registered: "2026-05", made: 2026 }), "none"],
    ["a new car that DVSA has no record of", car({ read: false, registered: "2026-05" }), "none"],
    ["a car with no date of first registration", car({ registered: null }), "none"],
    ["a car old enough to need no MOT", car({ registered: "1980-01", made: 1980 }), "none"],
    ["an old car with no known build year", car({ registered: "1980-01", made: null }), "none"],
    ["an old car built much later on paper", car({ registered: "1980-01", made: 2017 }), "none"],
  ])("%s", (_case, audit, gap) => {
    expect(motGap(audit, TODAY)).toBe(gap);
  });
});
