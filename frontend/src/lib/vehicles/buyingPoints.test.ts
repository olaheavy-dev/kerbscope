import { describe, expect, it } from "vitest";
import type { MotDefect, MotTestRecord, VehicleAuditResponse } from "./auditClient";
import { beforeNextMot, pricePoints } from "./buyingPoints";

const TODAY = "2026-12-25";
const item = (text: string, severity: string, extra = {}): MotDefect => ({
  text,
  severity,
  zone: "general",
  ...extra,
});
const mot = (
  completedDate: string,
  defects: MotDefect[],
  result = "PASSED",
  expiryDate: string | null = null,
): MotTestRecord => ({
  testNumber: `${completedDate}-${result}`,
  completedDate,
  result,
  odometerMiles: 1,
  defects,
  expiryDate,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
});
const car = (
  motHistory: MotTestRecord[],
  vehicle: { motStatus?: string; motExpiryDate?: string | null } = {},
  motHistoryRead = true,
) =>
  ({
    vehicle: { motStatus: "Valid", taxStatus: "Taxed", motExpiryDate: null, ...vehicle },
    motHistory,
    motHistoryRead,
  }) as unknown as VehicleAuditResponse;

const OLD = mot("2025-03-12", [item("Tyre worn (5.2.3 (e))", "ADVISORY")]);
const LATEST = mot(
  "2026-03-14",
  [
    item("Oil leak", "MINOR"),
    item("Tyre worn.", "ADVISORY"),
    item("Brake pipe corroded", "MAJOR"),
    item("Lamp aim", "PRS"),
    item("Undertray fitted", "ADVISORY", { note: "PartNotSeen" }),
  ],
  "FAILED",
);

describe("pricePoints", () => {
  it("names each open fault with its test dates, most serious first", () => {
    expect(pricePoints(car([OLD, LATEST])).map(({ text, recorded }) => [text, recorded])).toEqual([
      ["Brake pipe corroded", "Recorded at the MOT on 14 March 2026."],
      ["Oil leak", "Recorded at the MOT on 14 March 2026."],
      ["Tyre worn.", "Recorded at the MOT on 14 March 2026, and on 12 March 2025."],
    ]);
  });

  it.each([
    ["no tests", []],
    ["a clean latest test", [OLD, mot("2026-03-14", [])]],
    ["only faults fixed during the test", [mot("2026-03-14", [item("Lamp aim", "PRS")])]],
  ])("has none for %s", (_, history) => {
    expect(pricePoints(car(history))).toEqual([]);
  });
});

describe("beforeNextMot", () => {
  it("lists minor faults and advisories, and any fault that came back", () => {
    expect(beforeNextMot(car([OLD, LATEST]), TODAY).faults.map(({ text }) => text)).toEqual([
      "Oil leak",
      "Tyre worn.",
    ]);
    const cameBack = mot("2025-03-12", [item("Brake pipe corroded", "ADVISORY")]);
    expect(beforeNextMot(car([cameBack, LATEST]), TODAY).faults.map(({ text }) => text)).toEqual([
      "Oil leak",
      "Tyre worn.",
      "Brake pipe corroded",
    ]);
  });

  const pass = (expiry: string) => mot("2026-03-14", [], "PASSED", expiry);
  it.each([
    [
      "the later date when DVLA and DVSA differ",
      car([pass("2027-03-13")], { motExpiryDate: "2027-03-20" }),
      "The next MOT is due by 20 March 2027.",
    ],
    [
      "DVSA's date when DVLA has no status",
      car([pass("2027-03-13")], { motStatus: "No details held by DVLA" }),
      "The next MOT is due by 13 March 2027.",
    ],
    [
      "an MOT that ran out",
      car([pass("2026-12-24")]),
      "The MOT ran out on 24 December 2026. The car needs a new one.",
    ],
    [
      "an MOT that DVLA calls not valid",
      car([], { motStatus: "Not valid" }),
      "The MOT is not valid. The car needs a new one.",
    ],
    [
      "a pass that DVLA does not know about",
      car([pass("2027-03-13")], { motStatus: "Not valid" }),
      "DVSA has a pass that lasts until 13 March 2027, but DVLA says the MOT is not valid.",
    ],
    [
      "a fail while the older MOT still runs",
      car([mot("2026-12-20", [], "FAILED")], { motExpiryDate: "2027-01-10" }),
      "The latest MOT was a fail. DVLA says the older one lasts until 10 January 2027.",
    ],
    [
      "a car with no MOT date",
      car([], { motStatus: "No details held by DVLA" }),
      "The records do not say when the next MOT is due.",
    ],
  ])("says when it is due: %s", (_, audit, due) => {
    expect(beforeNextMot(audit, TODAY).due).toBe(due);
  });

  it("says when a newer test could not be read", () => {
    const audit = car([pass("2027-03-13")], { motExpiryDate: "2027-11-01" });
    expect(beforeNextMot(audit, TODAY).hasNewerTest).toBe(true);
    expect(beforeNextMot(car([pass("2027-03-13")]), TODAY).hasNewerTest).toBe(false);
  });
});
