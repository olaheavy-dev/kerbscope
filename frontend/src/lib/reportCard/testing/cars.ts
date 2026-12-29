import type { MotDefect, MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";

// Made-up cars for the tests of the report card: one for each kind that the card must show well, and every mix of the
// states that change its words.

export const TODAY = "2026-12-29";
export const PLATE = "YP17 KRI";

export const motTest = (
  completedDate: string,
  more: Partial<MotTestRecord> = {},
): MotTestRecord => ({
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

const defect = (text: string, severity: string, zone: string): MotDefect => ({
  text,
  severity,
  zone,
});
export const DISC = defect(
  "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened (1.1.14 (a) (ii))",
  "ADVISORY",
  "front_left_brake",
);
export const ARM = defect(
  "Nearside front suspension arm pin or bush worn but not resulting in excessive movement",
  "ADVISORY",
  "front_left_suspension",
);
export const HOSE = defect(
  "Offside front brake hose damaged and likely to fail",
  "DANGEROUS",
  "front_right_brake",
);
export const TREAD = defect(
  "Nearside rear tyre tread depth below requirements of 1.6mm",
  "MAJOR",
  "rear_left_tyre",
);
const WORDY = defect(
  `Vehicle structure corroded, ${"heavily surfaced and flaking ".repeat(5)}near plate YP17KRI`,
  "MINOR",
  "chassis_underbody",
);
const MANY = [
  ...Array.from({ length: 7 }, (_, index) =>
    defect(`Item to watch, number ${"abcdefg"[index]}`, "ADVISORY", "chassis_underbody"),
  ),
  DISC,
  ARM,
  WORDY,
  TREAD,
  HOSE,
];

export type Changes = Partial<Omit<VehicleAuditResponse, "vehicle" | "verification">> & {
  vehicle?: Partial<VehicleAuditResponse["vehicle"]>;
  verification?: Partial<VehicleAuditResponse["verification"]>;
};

const OLD = motTest("2025-03-14", { odometerMiles: 45_080, expiryDate: "2026-03-13" });
const NEW = motTest("2026-03-14", { odometerMiles: 54_120, expiryDate: "2027-03-13" });

export function car({ vehicle, verification, ...rest }: Changes = {}): VehicleAuditResponse {
  return {
    vehicle: {
      registrationNumber: PLATE,
      make: "FORD",
      model: "FIESTA ZETEC",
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
    motHistory: [OLD, NEW],
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "Euro 6 petrol cars meet London's ULEZ standard.",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 9_041,
      ...verification,
    },
    provenance: {
      vehicleSource: "live-production",
      motSource: "live",
      fetchedAtUtc: "2026-12-28T10:00:00Z",
    },
    ...rest,
  };
}

const fail = (defects: MotDefect[]) =>
  motTest("2026-03-14", { result: "FAILED", odometerMiles: 54_120, defects });
const DROP: Changes = {
  motHistory: [OLD, { ...NEW, odometerMiles: 30_100 }],
  verification: {
    clockingDetected: true,
    clockingFlags: [
      "The mileage went down from 45,080 on 2025-03-14 to 30,100 on 2026-03-14.",
      "The mileage went down from 30,100 on 2026-03-14 to 30,000 on 2026-03-15.",
    ],
    averageAnnualMiles: 0,
  },
};

export const KINDS: Record<string, Changes> = {
  "a clean car": {},
  "two items to watch": { motHistory: [OLD, { ...NEW, defects: [ARM, DISC] }] },
  "a failed MOT": {
    motHistory: [OLD, fail([DISC, TREAD, HOSE])],
    vehicle: { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
  },
  "many faults": { motHistory: [OLD, fail(MANY)], vehicle: { motStatus: "Not valid" } },
  "many items on a pass": {
    motHistory: [OLD, { ...NEW, defects: MANY.filter(({ severity }) => severity === "ADVISORY") }],
  },
  "a mileage drop": DROP,
  "a mileage drop and dangerous faults": {
    ...DROP,
    motHistory: [OLD, { ...fail([DISC, HOSE]), odometerMiles: 30_100 }],
  },
  "a new car with no MOT": {
    motHistory: [],
    vehicle: {
      motStatus: "No details held by DVLA",
      motExpiryDate: null,
      yearOfManufacture: 2025,
      monthOfFirstRegistration: "2025-06",
      typeApproval: "M1",
    },
    verification: { averageAnnualMiles: 0 },
  },
  "no answer from DVSA": {
    motHistory: [],
    motHistoryRead: false,
    provenance: {
      vehicleSource: "live-production",
      motSource: "unavailable",
      fetchedAtUtc: "2026-12-28T10:00:00Z",
    },
  },
  "a very long name": {
    vehicle: {
      make: "VOLKSWAGEN",
      model: "GOLF GT EDITION BLUEMOTION TECHNOLOGY TDI 150 DSG",
      fuelType: "HYBRID ELECTRIC",
      colour: "MULTI-COLOUR",
    },
  },
  "a name that needs a taller panel": {
    vehicle: {
      make: "MERCEDES-BENZ",
      model: "SPRINTER 319 PROGRESSIVE CREW CAB DROPSIDE EXTRA LONG WHEELBASE HIGH ROOF BLUETEC",
    },
  },
  "an unknown make": {
    vehicle: {
      make: "UNKNOWN",
      model: "UNKNOWN",
      yearOfManufacture: null,
      colour: "UNKNOWN",
      fuelType: "UNKNOWN",
    },
    verification: {
      ulezStatus: "Unknown",
      ulezReason: "Euro emissions status is not recorded by DVLA. Check with TfL.",
    },
  },
  "a recall, SORN and marked for export": {
    recall: "Outstanding",
    vehicle: { taxStatus: "SORN", taxDueDate: null, markedForExport: true },
    verification: { ulezStatus: "NotCompliant", ulezCompliant: false },
  },
};

/** Every mix of the states that change the words of the card. */
export function* everyCar(): Generator<[name: string, audit: VehicleAuditResponse]> {
  const note = {
    ...DISC,
    text: "Nearside front brake disc not visible",
    note: "PartNotSeen",
  } as const;
  const histories: Record<string, MotTestRecord[]> = {
    none: [],
    one: [NEW],
    clean: [OLD, NEW],
    items: [
      { ...OLD, defects: [ARM] },
      { ...NEW, defects: [ARM, DISC] },
    ],
    "items and a minor": [OLD, { ...NEW, defects: [DISC, WORDY] }],
    many: [OLD, { ...NEW, defects: MANY.filter(({ severity }) => !/MAJOR|DANG/.test(severity)) }],
    fixed: [OLD, { ...NEW, defects: [{ ...TREAD, severity: "PRS" }, note] }],
    "no grade": [OLD, { ...NEW, defects: [{ ...ARM, severity: "" }] }],
    "fail, then pass": [
      OLD,
      motTest("2026-03-12", { result: "FAILED", defects: [HOSE, DISC] }),
      NEW,
    ],
    "two fails, then pass": [
      OLD,
      motTest("2026-03-10", { result: "FAILED", defects: [TREAD] }),
      motTest("2026-03-12", { result: "FAILED", defects: [HOSE] }),
      { ...NEW, defects: [DISC] },
    ],
    fail: [OLD, fail(MANY)],
    "fail with no list": [OLD, fail([])],
    "no result": [OLD, { ...NEW, result: "ABANDONED", defects: [DISC], expiryDate: null }],
    "no reading": [OLD, { ...NEW, odometerAvailable: false }],
  };
  const flags = DROP.verification!;
  for (const [history, motHistory] of Object.entries(histories))
    for (const [mot, motStatus, motExpiryDate] of [
      ["valid", "Valid", "2027-03-13"],
      ["not valid", "Not valid", "2026-03-13"],
      ["newer at DVLA", "Valid", "2027-12-01"],
      ["no details", "No details held by DVLA", null],
      ["over", "Valid", "2026-12-01"],
    ] as const)
      for (const [tax, vehicle] of Object.entries({
        taxed: {},
        "tax was due": { taxDueDate: "2026-12-01" },
        untaxed: { taxStatus: "Untaxed", taxDueDate: null },
        SORN: { taxStatus: "SORN", taxDueDate: null },
        "tax not known": { taxStatus: "Unknown", taxDueDate: null },
      }))
        for (const ulezStatus of [
          "Compliant",
          "NotCompliant",
          "ProbablyCompliant",
          "ProbablyNotCompliant",
          "Unknown",
        ] as const)
          for (const extra of ["", "a drop", "a recall", "for export"]) {
            const isDrop = extra === "a drop" && motHistory.length > 1;
            yield [
              [history, mot, tax, ulezStatus, extra].join(", "),
              car({
                motHistory,
                recall: extra === "a recall" ? "Outstanding" : "Unknown",
                vehicle: {
                  motStatus,
                  motExpiryDate,
                  markedForExport: extra === "for export",
                  ...vehicle,
                },
                verification: {
                  ulezStatus,
                  ulezCompliant: ulezStatus === "Compliant",
                  ulezReason: ulezStatus.startsWith("Probably")
                    ? "Probably an answer, based on its age. Check with TfL."
                    : "The reason. Check with TfL.",
                  ...(isDrop ? flags : {}),
                },
              }),
            ];
          }
  yield ["not read", car(KINDS["no answer from DVSA"])];
}
