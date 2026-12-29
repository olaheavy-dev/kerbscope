import { describe, expect, it } from "vitest";

import { compareChecks, shortNames } from "@/lib/compare/checks";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const TODAY = "2026-12-26";
const test = (completedDate: string, more: Partial<MotTestRecord> = {}): MotTestRecord => ({
  testNumber: completedDate,
  completedDate,
  result: "PASSED",
  odometerMiles: 40_000,
  defects: [],
  expiryDate: null,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
  ...more,
});
const FIRST = test("2025-03-14", { expiryDate: "2026-03-13" });
const LAST = test("2026-03-14", { odometerMiles: 54_120, expiryDate: "2027-03-13" });
const SILL = { text: "Rear sill corroded", severity: "MAJOR", zone: "body" };
const BRAKE = { text: "Front brake disc worn", severity: "ADVISORY", zone: "front_left_brake" };
const FAIL = test("2026-03-12", { result: "FAILED", defects: [SILL] });

type Changes = Partial<Omit<VehicleAuditResponse, "vehicle" | "verification">> & {
  vehicle?: Partial<VehicleAuditResponse["vehicle"]>;
  verification?: Partial<VehicleAuditResponse["verification"]>;
};
const car = ({ vehicle, verification, ...rest }: Changes = {}) =>
  ({
    vehicle: {
      registrationNumber: "YP17 KRI",
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      fuelType: "PETROL",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      taxDueDate: "2027-03-01",
      motExpiryDate: "2027-03-13",
      markedForExport: false,
      ...vehicle,
    },
    motHistory: [FIRST, LAST],
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 9_040,
      ...verification,
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
    ...rest,
  }) as VehicleAuditResponse;

const rowsFor = (one: Changes, two: Changes = {}) => compareChecks([car(one), car(two)], TODAY);
const titles = (one: Changes, two?: Changes) => rowsFor(one, two).map(({ title }) => title);
const row = (title: string, one: Changes, two?: Changes) =>
  rowsFor(one, two).find((found) => found.title === title)!;
const statuses = (title: string, one: Changes, two?: Changes) =>
  row(title, one, two).cells?.map(({ status }) => status);

describe("compareChecks", () => {
  it.each<[Changes, string | null, string]>([
    [{ recall: "Unknown" }, "unknown", "DVSA does not say"],
    [{ recall: "NoneOutstanding" }, "good", "shows no safety recall"],
    [{ motHistory: [], motHistoryRead: false }, "unknown", "could not check"],
  ])("never calls the other car clear of recalls without a plain no: %o", (other, status, text) => {
    const found = row("Recall", { recall: "Outstanding" }, other);
    expect(found.cells?.map((cell) => cell.status)).toEqual(["problem", status]);
    expect(found.cells?.[1].text).toContain(text);
    expect(titles(other)).not.toContain("Recall");
  });

  it("keeps one order, and puts the most serious check first whichever car has it", () => {
    const usual = ["Last MOT result", "Mileage", "MOT validity", "Age and fuel", "Tax", "ULEZ"];
    expect(titles({})).toEqual(usual);
    const drop: Changes = { verification: { clockingDetected: true, clockingFlags: ["Drop"] } };
    expect(titles(drop)[0]).toBe("Mileage");
    expect(titles({}, drop)).toEqual(titles(drop));
    const ulez: Changes = { verification: { ulezStatus: "NotCompliant", ulezCompliant: false } };
    expect(titles({}, ulez)[0]).toBe("ULEZ");
  });

  it("gives one line for tax and ULEZ only when both cars are the same", () => {
    expect(row("Tax", {}).both?.text).toMatch(/^Both are taxed\./);
    expect(row("ULEZ", {}).both?.text).toMatch(/^Both meet the standard/);
    const pays: Changes = { verification: { ulezStatus: "NotCompliant", ulezCompliant: false } };
    expect(row("ULEZ", pays, pays).both).toMatchObject({ status: "cost" });
    expect(row("ULEZ", pays, pays).both?.text).toMatch(/^Neither meets the standard/);
    expect(statuses("ULEZ", pays)).toEqual(["cost", "good"]);
    expect(statuses("Tax", { vehicle: { taxStatus: "SORN" } })).toEqual(["ask", "good"]);
  });

  it("says for each car what is not known, and never calls it good", () => {
    const unread: Changes = {
      motHistory: [],
      motHistoryRead: false,
      vehicle: {
        yearOfManufacture: null,
        fuelType: "UNKNOWN",
        taxStatus: "Unknown",
        taxDueDate: null,
        motStatus: "Unknown",
        motExpiryDate: null,
      },
      verification: { ulezStatus: "Unknown", ulezCompliant: false },
    };
    for (const title of ["Last MOT result", "Mileage", "MOT validity", "Tax", "ULEZ"]) {
      expect([title, statuses(title, unread)?.[0]]).toEqual([title, "unknown"]);
      expect([title, statuses(title, unread, unread)]).toEqual([title, ["unknown", "unknown"]]);
    }
    expect(row("Age and fuel", unread).cells?.map(({ text }) => text)).toEqual([
      "Year not known. Fuel not known.",
      "Made in 2017. Petrol.",
    ]);
  });

  it("says that a car has no tests, when the other one has", () => {
    const [cell] = row("Last MOT result", { motHistory: [] }).cells!;
    expect(cell).toEqual({
      status: "unknown",
      text: "There are no MOT tests on record for this car.",
    });
  });

  it("lists the faults of each car", () => {
    const faulty = { motHistory: [FIRST, { ...LAST, defects: [BRAKE] }] };
    const { cells } = row("Last MOT result", faulty);
    expect(cells?.[0]).toMatchObject({
      status: "ask",
      items: [{ text: "Front brake disc worn. Advisory." }],
    });
    expect(cells?.[1]).toMatchObject({ status: "good", items: [] });
  });

  it("shows a failed test beside the other car's true state", () => {
    const failed = { motHistory: [FIRST, FAIL, LAST] };
    expect(titles({})).not.toContain("Failed test");
    expect(row("Last MOT result", failed).cells?.[0]).toMatchObject({
      status: "ask",
      text: "It passed on 14 March 2026. The tester listed no faults. It failed a test before that.",
    });
    const twice = { motHistory: [FIRST, FAIL, { ...FAIL, testNumber: "2" }, LAST] };
    expect(row("Last MOT result", twice).cells?.[0].text).toMatch(
      /It failed 2 tests before that\.$/,
    );
    expect(titles(failed, twice)).toContain("Failed tests");
    const beside = (other: Changes) => row("Failed test", failed, other).cells![1];
    expect(row("Failed test", failed).cells?.[0]?.items?.[0]?.text).toContain("Rear sill corroded");
    expect(beside({})).toEqual({
      status: null,
      text: "It did not fail a test just before its last MOT.",
    });
    expect(beside({ motHistory: [], motHistoryRead: false }).status).toBe("unknown");
    expect(beside({ motHistory: [] }).status).toBe("unknown");
    expect(beside({ motHistory: [FIRST, { ...LAST, result: "FAILED" }] }).status).toBe("problem");
    expect(beside({ motHistory: [FIRST, { ...LAST, result: "ABANDONED" }] }).status).toBe(
      "unknown",
    );
    expect(beside({ motHistory: [FIRST, FAIL, { ...LAST, defects: [SILL] }] }).text).toMatch(
      /^It failed too/,
    );
  });

  it("never says that a car did not fail when the record does not show it", () => {
    const beside = (other: Changes) =>
      row("Failed test", { motHistory: [FIRST, FAIL, LAST] }, other).cells![1];
    // DVLA has a later date than any test that we read.
    expect(beside({ vehicle: { motExpiryDate: "2027-12-01" } })).toEqual({
      status: "unknown",
      text: "DVLA shows a newer MOT that we could not read.",
    });
    const abandoned = { ...FAIL, result: "ABANDONED" };
    expect(beside({ motHistory: [FIRST, abandoned, LAST] }).status).toBe("unknown");
    // A failed test with no faults on record, or only ones fixed during the test.
    for (const defects of [[], [{ ...SILL, severity: "PRS" }]]) {
      expect(beside({ motHistory: [FIRST, { ...FAIL, defects }, LAST] })).toEqual({
        status: "ask",
        text: "It failed too. The record lists no other faults from that test.",
      });
    }
  });

  it("keeps the items of a pass that came after a fail", () => {
    const fixed = { ...LAST, defects: [{ ...BRAKE, severity: "PRS" }] };
    const [cell] = row("Last MOT result", { motHistory: [FIRST, FAIL, fixed] }).cells!;
    expect(cell.status).toBe("ask");
    expect(cell.items?.[0]?.text).toContain("Front brake disc worn");
  });

  it("keeps an estimated ULEZ result as not known, for each car", () => {
    const maybe: Changes = { verification: { ulezStatus: "ProbablyCompliant" } };
    expect(statuses("ULEZ", maybe, maybe)).toEqual(["unknown", "unknown"]);
  });

  it("writes fuels with more than one word well", () => {
    const fuel = (fuelType: string) =>
      row("Age and fuel", { vehicle: { fuelType } }).cells![0].text;
    expect(fuel("GAS BI-FUEL")).toBe("Made in 2017. Gas bi-fuel.");
    expect(fuel("HYBRID ELECTRIC")).toBe("Made in 2017. Hybrid electric.");
  });

  it("shows export only when a car is marked for it", () => {
    expect(titles({})).not.toContain("Export");
    const marked = row("Export", { vehicle: { markedForExport: true } });
    expect(marked.cells?.map(({ status, text }) => [status, text])).toEqual([
      ["ask", "DVLA has it marked for export."],
      [null, "Not marked for export."],
    ]);
    const unknown = { vehicle: { markedForExport: null } };
    expect(statuses("Export", { vehicle: { markedForExport: true } }, unknown)).toEqual([
      "ask",
      "unknown",
    ]);
  });
});

it("names each car so that they can be told apart", () => {
  const golf = car({ vehicle: { registrationNumber: "LD21 VWI", model: "GOLF LIFE" } });
  expect(shortNames([car(), golf])).toEqual(["Fiesta", "Golf Life"]);
  const twin = car({ vehicle: { registrationNumber: "BD18 KMI", model: "Fiesta" } });
  expect(shortNames([car(), twin])).toEqual(["YP17 KRI", "BD18 KMI"]);
  const noModel = car({ vehicle: { registrationNumber: "SF14 HTI", model: "Unknown" } });
  expect(shortNames([car(), noModel])).toEqual(["Fiesta", "SF14 HTI"]);
});
