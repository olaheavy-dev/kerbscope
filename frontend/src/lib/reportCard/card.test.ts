import { describe, expect, it } from "vitest";
import { cardFileName, reportCard, type CardRow } from "@/lib/reportCard/card";
import type { MotDefect, MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";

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
const BRAKE: MotDefect = {
  text: "Nearside front brake disc worn, pitted or scored (1.1.14 (a) (ii))",
  severity: "ADVISORY",
  zone: "front_left_brake",
};
const HOSE: MotDefect = {
  text: "Offside front brake hose damaged",
  severity: "DANGEROUS",
  zone: "front_right_brake",
};

type Changes = Partial<Omit<VehicleAuditResponse, "vehicle" | "verification">> & {
  vehicle?: Partial<VehicleAuditResponse["vehicle"]>;
  verification?: Partial<VehicleAuditResponse["verification"]>;
};

function car({ vehicle, verification, ...rest }: Changes = {}): VehicleAuditResponse {
  return {
    vehicle: {
      registrationNumber: "YP17 KRI",
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      colour: "SILVER",
      fuelType: "PETROL",
      engineCapacityCc: 998,
      co2Emissions: 99,
      euroStatus: "EURO 6",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      taxDueDate: "2027-03-01",
      motExpiryDate: "2027-03-13",
      dateOfLastV5CIssued: null,
      markedForExport: false,
      monthOfFirstRegistration: "2017-03",
      ...vehicle,
    },
    motHistory: [
      test("2025-03-14", { odometerMiles: 45_080, expiryDate: "2026-03-13" }),
      test("2026-03-14", { odometerMiles: 54_120, expiryDate: "2027-03-13" }),
    ],
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "EURO 6 petrol meets the standard.",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 9_040,
      ...verification,
    },
    provenance: { vehicleSource: "mock", motSource: "mock" },
    ...rest,
  };
}

const cardOf = (changes?: Changes) => reportCard(car(changes), TODAY);
const row = (rows: CardRow[], title: string) => rows.find((one) => one.title === title);

describe("reportCard", () => {
  it("says good only for checks that ran and found nothing", () => {
    const card = cardOf();
    expect(card.headline).toBe("Nothing worrying on its records");
    expect(card.name).toBe("2017 Ford Fiesta");
    expect(card.details).toBe("Petrol, silver");
    expect(card.rows.map(({ title, status, text }) => [title, status, text])).toEqual([
      ["MOT", "good", "Valid until 13 March 2027. It passed all 2 tests on record."],
      ["Last MOT", "good", "It passed on 14 March 2026. The tester listed no faults."],
      [
        "Mileage",
        "good",
        "54,120 miles at the last reading. About 9,040 miles a year, with no drop.",
      ],
      [
        "Tax and ULEZ",
        "good",
        "Taxed. Tax is due on 1 March 2027. It meets the standard for London's Ultra Low Emission Zone.",
      ],
    ]);
    expect(card.questions).toContain("Is any finance still owed on the car?");
    expect(card.source).toMatch(/^Sample data, not a real car\./);
  });

  it("numbers the faults as on the car, and says when one came up before", () => {
    const card = cardOf({
      motHistory: [
        test("2025-03-14", { defects: [BRAKE] }),
        test("2026-03-14", { odometerMiles: 50_000, expiryDate: "2027-03-13", defects: [BRAKE] }),
      ],
    });
    const last = row(card.rows, "Last MOT")!;
    expect(last.status).toBe("ask");
    expect(last.text).toBe("It passed on 14 March 2026. The tester noted 1 thing to watch.");
    expect(last.items).toEqual([
      {
        number: 1,
        text: "Nearside front brake disc worn, pitted or scored. Advisory.",
        seenBefore: "This also came up on 14 March 2025.",
      },
    ]);
    expect(card.pins.map(({ number }) => number)).toEqual([1]);
  });

  it("puts problems first", () => {
    const { rows } = cardOf({
      motHistory: [
        test("2025-03-14", { odometerMiles: 82_400 }),
        test("2026-03-14", { odometerMiles: 58_900, result: "FAILED", defects: [HOSE] }),
      ],
      vehicle: { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
      verification: {
        clockingDetected: true,
        clockingFlags: ["It went down on 2026-03-14."],
        ulezStatus: "NotCompliant",
        ulezCompliant: false,
      },
    });
    expect(rows.map(({ title, status }) => [title, status])).toEqual([
      ["MOT", "problem"],
      ["Last MOT", "problem"],
      ["Mileage", "problem"],
      ["ULEZ", "cost"],
      ["Tax", "good"],
    ]);
    const mileage = row(rows, "Mileage")!;
    expect(mileage.text).toMatch(/^It went down on 14 March 2026\. That can mean clocking/);
    expect(mileage.readings?.map(({ x, y, isDrop }) => [x, y, isDrop])).toEqual([
      [0, 1, false],
      [1, 0, true],
    ]);
  });

  it("never calls the MOT good when the car failed just before it passed", () => {
    const { rows } = cardOf({
      motHistory: [
        test("2026-03-12", { result: "FAILED", defects: [HOSE] }),
        test("2026-03-14", { odometerMiles: 40_001, expiryDate: "2027-03-13" }),
      ],
    });
    expect(row(rows, "MOT")).toMatchObject({
      status: "ask",
      text: "Valid until 13 March 2027. It failed its MOT on 12 March 2026, then passed on 14 March 2026.",
    });
    expect(row(rows, "Last MOT")).toBeUndefined();
    expect(row(rows, "Failed test")?.items).toEqual([
      { number: null, text: "Offside front brake hose damaged. Dangerous.", seenBefore: null },
    ]);
  });

  it.each([
    ["the history could not be read", { motHistory: [], motHistoryRead: false }],
    ["there is no MOT on record", { motHistory: [], vehicle: { motStatus: "No details held" } }],
    ["DVLA knows a newer MOT", { vehicle: { motExpiryDate: "2027-12-01" } }],
  ] as [string, Changes][])("says not known when %s", (_, changes) => {
    const { rows } = cardOf(changes);
    const checks = ["MOT", "Last MOT"].map((title) => row(rows, title)?.status);
    expect(checks).toContain("unknown");
    expect(row(rows, "Last MOT")?.status).not.toBe("good");
  });

  it("does not say the mileage is good with one reading or none", () => {
    const one = cardOf({ motHistory: [test("2026-03-14", { expiryDate: "2027-03-13" })] });
    expect(row(one.rows, "Mileage")?.status).toBe("unknown");
    expect(row(one.rows, "Mileage")?.readings).toBeUndefined();
    const none = cardOf({ motHistory: [] });
    expect(row(none.rows, "Mileage")).toMatchObject({
      status: "unknown",
      text: "There are no mileage readings on record.",
    });
  });

  it.each([
    ["Unknown", "Taxed", "ULEZ", "unknown"],
    ["ProbablyCompliant", "Taxed", "ULEZ", "unknown"],
    ["ProbablyNotCompliant", "Taxed", "ULEZ", "unknown"],
    ["NotCompliant", "Taxed", "ULEZ", "cost"],
    ["Compliant", "Untaxed", "Tax", "cost"],
    ["Compliant", "SORN", "Tax", "ask"],
    ["Compliant", "Something new", "Tax", "unknown"],
  ] as const)("ULEZ %s and tax %s give %s: %s", (ulezStatus, taxStatus, title, status) => {
    const { rows } = cardOf({ vehicle: { taxStatus }, verification: { ulezStatus } });
    expect(row(rows, title)?.status).toBe(status);
    expect(row(rows, "Tax and ULEZ")).toBeUndefined();
  });

  it("asks about tax that was due", () => {
    const { rows } = cardOf({ vehicle: { taxDueDate: "2026-12-01" } });
    expect(row(rows, "Tax")).toMatchObject({
      status: "ask",
      text: "Taxed. Tax was due on 1 December 2026.",
    });
  });

  it("shows the car as marked for export", () => {
    expect(row(cardOf({ vehicle: { markedForExport: true } }).rows, "Export")?.status).toBe("ask");
  });

  it("gives the day the records came, never the word today", () => {
    const card = cardOf({
      provenance: {
        vehicleSource: "live-production",
        motSource: "live",
        fetchedAtUtc: "2026-12-25T23:30:00Z",
      },
    });
    expect(card.checkedOn).toBe("25 December 2026");
    expect(card.source).toContain("fetched 25 December 2026, 11:30pm");
    expect(card.source).not.toMatch(/today|yesterday/);
  });

  it("has no plate in the words or the file name", () => {
    const { plate, ...rest } = cardOf();
    expect(plate).toBe("YP17 KRI");
    expect(JSON.stringify(rest)).not.toMatch(/YP17/);
    expect(cardFileName(rest, "pdf")).toBe("report-card-2017-ford-fiesta.pdf");
    expect(cardFileName({ name: "This car" }, "png")).toBe("report-card-this-car.png");
  });
});
