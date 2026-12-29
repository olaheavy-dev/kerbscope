import { describe, expect, it } from "vitest";
import { cardFileName, reportCard, type CardRow } from "@/lib/reportCard/card";
import type { MotDefect, MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { plainPlate } from "@/lib/vehicles/plate";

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
      averageAnnualMiles: 9_041,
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
    expect(card.headline).toBe("No current problems on its official records");
    expect(card.name).toBe("2017 Ford Fiesta");
    expect(card.details).toBe("Petrol, silver");
    expect(card.rows.map(({ title, status, text }) => [title, status, text])).toEqual([
      ["MOT validity", "good", "Valid until 13 March 2027. It passed both tests on record."],
      ["Last MOT result", "good", "It passed on 14 March 2026. The tester listed no faults."],
      [
        "Mileage",
        "good",
        "54,120 miles at the last reading. About 9,000 miles a year, with no drop.",
      ],
      [
        "Tax and ULEZ",
        "good",
        "Taxed. Tax is due on 1 March 2027. The tax does not come with the car, so you must tax it before you drive it. The car meets the standard for London's Ultra Low Emission Zone.",
      ],
    ]);
    expect(card.questions).toContain("Is any finance still owed on the car?");
    expect(card.source).toMatch(/^Sample data, not a real car\./);
  });

  it("shows a recall that is not fixed, and says nothing when DVSA does not know", () => {
    expect(row(cardOf({ recall: "Outstanding" }).rows, "Recall")).toMatchObject({
      status: "problem",
      text: "DVSA's record shows a safety recall that still needs fixing.",
    });
    expect(row(cardOf({ recall: "Unknown" }).rows, "Recall")).toBeUndefined();
  });

  it("numbers the faults as on the car, and says when one came up before", () => {
    const card = cardOf({
      motHistory: [
        test("2025-03-14", { defects: [BRAKE] }),
        test("2026-03-14", { odometerMiles: 50_000, expiryDate: "2027-03-13", defects: [BRAKE] }),
      ],
    });
    const last = row(card.rows, "Last MOT result")!;
    expect(last.status).toBe("ask");
    expect(last.text).toBe("It passed on 14 March 2026. The tester noted 1 item to watch.");
    expect(last.items).toEqual([
      {
        number: 1,
        text: "Nearside front brake disc worn, pitted or scored. Advisory.",
        seenBefore: "This also came up on 14 March 2025.",
      },
    ]);
    expect(card.pins.map(({ number }) => number)).toEqual([1]);
  });

  it("marks the tyre behind the bumper as hidden and keeps the visible brake solid", () => {
    const tyre = { ...BRAKE, zone: "front_right_tyre", text: "Offside front tyre worn" };
    const card = cardOf({ motHistory: [test("2026-03-14", { defects: [tyre, BRAKE] })] });
    expect(card.pins).toMatchObject([
      { number: 1, hidden: true },
      { number: 2, hidden: false },
    ]);
    expect(card.caption).toContain("A dashed pin marks a part the car hides in this picture.");
    expect(cardOf().caption).not.toContain("dashed");
  });

  it("explains a dashed pin on the short card only when that card has one", () => {
    const tyre = { ...BRAKE, zone: "front_right_tyre", text: "Offside front tyre worn" };
    const shortOf = (...defects: (typeof BRAKE)[]) =>
      cardOf({ motHistory: [test("2026-03-14", { defects })] }).short;
    const hidden = shortOf(tyre, BRAKE);
    expect(hidden.pins.some((pin) => pin.hidden)).toBe(true);
    expect(hidden.source).toContain("A dashed pin marks a part the car hides in this picture.");
    expect(shortOf(BRAKE).source).not.toContain("dashed");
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
      ["MOT validity", "problem"],
      ["Last MOT result", "problem"],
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
    expect(row(rows, "MOT validity")).toMatchObject({
      status: "ask",
      text: "Valid until 13 March 2027. It failed its MOT on 12 March 2026, then passed on 14 March 2026.",
    });
    expect(row(rows, "Last MOT result")).toBeUndefined();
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
    const checks = ["MOT validity", "Last MOT result"].map((title) => row(rows, title)?.status);
    expect(checks).toContain("unknown");
    expect(row(rows, "Last MOT result")?.status).not.toBe("good");
  });

  it("says when the first MOT is due for a car that is too new for one", () => {
    const { rows } = cardOf({
      motHistory: [],
      vehicle: {
        motStatus: "No details held by DVLA",
        motExpiryDate: null,
        monthOfFirstRegistration: "2025-06",
        typeApproval: "M1",
      },
    });
    expect(row(rows, "MOT validity")).toMatchObject({
      status: "unknown",
      text: "First MOT due in June 2028 in England, Scotland and Wales. There are no MOT tests on record for this car.",
    });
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
      text: "Taxed. Tax was due on 1 December 2026. The tax does not come with the car, so you must tax it before you drive it.",
    });
  });

  it.each([
    [
      "no tests on record",
      true,
      "DVLA says that it is valid until 13 March 2027. There are no MOT tests on record for this car.",
    ],
    [
      "a history that could not be read",
      false,
      "DVLA says that it is valid until 13 March 2027. We could not read its tests.",
    ],
  ])("does not call the MOT good with %s, even when DVLA says Valid", (_, motHistoryRead, text) => {
    const { rows } = cardOf({ motHistory: [], motHistoryRead });
    expect(row(rows, "MOT validity")).toMatchObject({ status: "unknown", text });
  });

  it.each([
    ["expired", { motStatus: "Not valid", motExpiryDate: "2026-03-13" }, "2026-03-13", "problem"],
    ["DVLA disagrees", { motStatus: "Not valid" }, "2027-03-13", "ask"],
  ] as const)(
    "still tells of a recent fail when the MOT has %s",
    (_, vehicle, expiryDate, status) => {
      const { rows } = cardOf({
        vehicle,
        motHistory: [test("2025-03-12", { result: "FAILED" }), test("2025-03-14", { expiryDate })],
      });
      expect(row(rows, "MOT validity")?.status).toBe(status);
      expect(row(rows, "MOT validity")?.text).toContain(
        "It failed its MOT on 12 March 2025, then passed on 14 March 2025.",
      );
    },
  );

  it.each(["2026-03-14", "2026-03-16"])(
    "does not call the mileage good from a test and its retest on %s",
    (retest) => {
      const { rows } = cardOf({
        motHistory: [
          test("2026-03-14", { result: "FAILED" }),
          test(retest, { expiryDate: "2027-03-13" }),
        ],
        verification: { averageAnnualMiles: 0 },
      });
      expect(row(rows, "Mileage")).toMatchObject({
        status: "unknown",
        text: expect.stringMatching(
          /^40,000 miles on .* The mileage readings are too close together to show a pattern\.$/,
        ),
      });
    },
  );

  it("says when the newest test has no mileage", () => {
    const { rows } = cardOf({
      motHistory: [
        test("2023-03-14", { odometerMiles: 30_000 }),
        test("2024-03-14", { odometerMiles: 39_000 }),
        test("2026-03-14", { odometerAvailable: false, expiryDate: "2027-03-13" }),
      ],
    });
    expect(row(rows, "Mileage")).toMatchObject({
      status: "unknown",
      text: "39,000 miles on 14 March 2024. The newest MOT has no mileage reading.",
    });
  });

  it("shows a part that the tester could not see", () => {
    const { rows } = cardOf({
      motHistory: [
        test("2026-03-14", {
          expiryDate: "2027-03-13",
          defects: [
            { text: "Child seat fitted", severity: "ADVISORY", zone: "other", note: "PartNotSeen" },
            { text: "Undertrays fitted", severity: "ADVISORY", zone: "other", note: "Information" },
          ],
        }),
      ],
    });
    expect(row(rows, "Last MOT result")).toMatchObject({
      status: "good",
      items: [{ number: null, text: "Child seat fitted. The tester could not see this part." }],
    });
  });

  it("hides a plate that the tester typed", () => {
    const { plate, ...rest } = cardOf({
      motHistory: [
        test("2026-03-12", {
          result: "FAILED",
          defects: [{ ...HOSE, text: "Plate YP17KRI faded" }],
        }),
        test("2026-03-14", {
          defects: [{ ...BRAKE, text: "Rear plate yp17 kri deteriorated" }],
        }),
      ],
    });
    expect(plate).toBe("YP17 KRI");
    expect(plainPlate(JSON.stringify(rest))).not.toContain("YP17KRI");
    expect(rest.questions.join(" ")).toContain("Rear plate (number plate) deteriorated");
  });

  it.each([
    ["YP17 KRI", "YP17.KRI"],
    ["YP17 KRI", "YP17_KRI"],
    ["YP17 KRI", "Y P 1 7 – k r i"],
    ["YP17 KRI", "REGYP17KRIREAR"],
    ["A123 BCD", "a123bcd"],
    ["AIZ 7", "AIZ7"],
    ["NO 1", "NO 1"],
  ])("hides the plate %s typed as %s", (registrationNumber, typed) => {
    const { rows } = cardOf({
      vehicle: { registrationNumber },
      motHistory: [test("2026-03-14", { defects: [{ ...BRAKE, text: `Plate ${typed} faded` }] })],
    });
    const { text } = row(rows, "Last MOT result")!.items![0]!;
    expect(text).toContain("(number plate)");
    expect(text).not.toContain(typed);
  });

  it("leaves normal words alone when the plate is very short", () => {
    const { rows } = cardOf({
      vehicle: { registrationNumber: "NO 1" },
      motHistory: [
        test("2026-03-14", { defects: [{ ...BRAKE, text: "Exhaust leak at No 1 cylinder" }] }),
      ],
    });
    expect(row(rows, "Last MOT result")!.items![0]!.text).toBe(
      "Exhaust leak at No 1 cylinder. Advisory.",
    );
  });

  it("never puts the green answer above a check that is not good", () => {
    const pass = { expiryDate: "2027-03-13" };
    const note: MotDefect = { ...BRAKE, note: "PartNotSeen" };
    const histories = [
      [],
      [test("2026-03-14", pass)],
      [test("2026-03-14"), test("2026-03-14", pass)],
      [test("2025-03-14"), test("2026-03-14", pass)],
      [test("2025-03-14"), test("2026-03-14", { ...pass, odometerAvailable: false })],
      [test("2025-03-14"), test("2026-03-14", { ...pass, defects: [note] })],
      [test("2025-03-14"), test("2026-03-14", { ...pass, defects: [BRAKE] })],
      [
        test("2025-03-14"),
        test("2026-03-14", { ...pass, defects: [{ ...HOSE, severity: "PRS" }] }),
      ],
      [test("2025-03-14"), test("2026-03-12", { result: "FAILED" }), test("2026-03-14", pass)],
      [test("2025-03-14"), test("2026-03-14", { result: "FAILED" })],
      [test("2025-03-14"), test("2026-03-14", { result: "ABANDONED" })],
    ];
    let green = 0;
    for (const motHistory of histories)
      for (const motHistoryRead of [true, false])
        for (const motStatus of ["Valid", "Not valid", "No details held by DVLA"])
          for (const motExpiryDate of [null, "2026-12-01", "2027-03-13", "2027-12-01"])
            for (const taxStatus of ["Taxed", "Untaxed", "SORN", "Unknown"])
              for (const ulezStatus of ["Compliant", "NotCompliant", "Unknown"] as const) {
                if (!motHistoryRead && motHistory.length > 0) continue;
                const card = cardOf({
                  motHistory,
                  motHistoryRead,
                  vehicle: { motStatus, motExpiryDate, taxStatus },
                  verification: { ulezStatus },
                });
                if (card.tone !== "clear") continue;
                green++;
                expect(card.rows.map(({ status }) => status)).toEqual(card.rows.map(() => "good"));
              }
    expect(green).toBeGreaterThan(0);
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
    expect(plainPlate(JSON.stringify(rest))).not.toContain("YP17KRI");
    expect(cardFileName(rest, "pdf")).toBe("report-card-2017-ford-fiesta.pdf");
    expect(cardFileName({ name: "This car" }, "png")).toBe("report-card-this-car.png");
  });
});
