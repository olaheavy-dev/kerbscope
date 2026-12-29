import { describe, expect, it } from "vitest";

import { noDriveReason } from "@/components/chat/noDrive";
import { glances } from "@/components/chat/glance";
import { motCheck } from "@/components/OtherChecks";
import { reportCard } from "@/lib/reportCard/card";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { firstMot } from "@/lib/vehicles/firstMot";
import { viewingChecks } from "@/lib/vehicles/viewing";

const car = (month: string | null, recorded: string | null = null, made: number | null = 2023) =>
  ({
    vehicle: {
      registrationNumber: "NK25ZTI",
      make: "KIA",
      model: "PICANTO",
      yearOfManufacture: made,
      fuelType: "PETROL",
      colour: "RED",
      motStatus: "No details held by DVLA",
      motExpiryDate: null,
      monthOfFirstRegistration: month,
      bodyArchetype: "Hatchback",
      typeApproval: "M1",
      taxStatus: "Taxed",
      taxDueDate: "2099-03-01",
    },
    motTestDueDate: recorded,
    motHistory: [],
    motHistoryRead: true,
    recall: "None",
    provenance: { vehicleSource: "live-production", motSource: "live-production" },
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 0,
    },
  }) as unknown as VehicleAuditResponse;

const day = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);
const LINE = "Check that it has a valid MOT before you drive it.";

/** What each screen says about the first MOT on a day. */
function screens(audit: VehicleAuditResponse, today: string) {
  const reason = noDriveReason(audit, today);
  return {
    reason,
    hasLine: viewingChecks(audit, reason).own.some(({ text }) => text === LINE),
    tile: glances(audit, today).mot.label,
    check: motCheck(audit, today).title,
    card: JSON.stringify(reportCard(audit, today)).includes("First MOT due"),
  };
}
const NOT_DUE = {
  reason: null,
  hasLine: false,
  tile: "First MOT due",
  check: "First MOT due",
  card: true,
};
const MAY_BE_DUE = {
  reason: "mot-unclear",
  hasLine: true,
  tile: "MOT",
  check: "MOT status not known",
  card: false,
};

// Registered in each month of two years, and seen on each day from the month before the first MOT to the month
// after it. We know only the month, so the MOT can already be due on the first day of that month.
describe("the first MOT, worked out from the month", () => {
  const months = Array.from({ length: 24 }, (_, index) => [
    2023 + Math.floor(index / 12),
    index % 12,
  ]);
  it.each(months)("registered in %i, month %i", (year, month) => {
    const audit = car(`${year}-${String(month! + 1).padStart(2, "0")}`);
    const firstOfMonth = day(year! + 3, month!, 1);
    for (let offset = -31; offset <= 62; offset += 1) {
      const today = day(year! + 3, month!, 1 + offset);
      expect({ today, ...screens(audit, today) }).toEqual({
        today,
        ...(today < firstOfMonth ? NOT_DUE : MAY_BE_DUE),
      });
    }
  });
});

it("trusts a day from DVSA until it has passed", () => {
  for (let offset = -40; offset <= 40; offset += 1) {
    const today = day(2026, 11, 31 + offset);
    expect({ today, ...screens(car("2023-12", "2026-12-31"), today) }).toEqual({
      today,
      ...(today <= "2026-12-31" ? NOT_DUE : MAY_BE_DUE),
    });
  }
});

describe("a first MOT date from DVSA that cannot be true", () => {
  const TODAY = "2026-12-29";
  const read = (
    month: string | null,
    recorded: string,
    made: number | null = 2026,
    today = TODAY,
  ) => firstMot(car(month, recorded, made), today);
  const estimate = firstMot(car("2026-09"), TODAY);

  it.each(["9999-12-31", "0001-01-01", "1900-01-01", "2026-08-31", "2031-10-01"])(
    "uses the estimate in place of %s",
    (recorded) => {
      expect(estimate).toMatchObject({ when: "September 2029", isRecorded: false });
      expect(read("2026-09", recorded)).toEqual(estimate);
    },
  );

  it.each([
    ["in the month of registration, as for a taxi in Northern Ireland", "2026-09-01"],
    ["after one year, as for a taxi in Great Britain", "2027-09-10"],
    ["after three years, as for a car in Great Britain", "2029-09-10"],
    ["after four years, as for a car in Northern Ireland", "2030-09-10"],
    ["on the last day that we accept", "2031-09-30"],
  ])("keeps a date %s", (_, recorded) => {
    expect(read("2026-09", recorded)).toMatchObject({ isRecorded: true });
  });

  it("measures from today when DVLA gives no month", () => {
    expect(read(null, "2027-02-15")).toMatchObject({ when: "15 February 2027", isRecorded: true });
    for (const recorded of ["9999-12-31", "1900-01-01"]) expect(read(null, recorded)).toBeNull();
  });

  // Section 47 of the Road Traffic Act 1988: three years from the last day of the year it was made.
  it("keeps a date before the month for a car that was used abroad first", () => {
    expect(read("2026-09", "2025-12-31", 2022)).toMatchObject({
      when: "31 December 2025",
      isRecorded: true,
      isPast: true,
    });
    for (const recorded of ["2025-11-30", "1900-01-01"])
      expect(read("2026-09", recorded, 2022)).toEqual(estimate);
  });

  it("goes back to the year the car was made when DVLA gives no month", () => {
    expect(read(null, "2019-05-01", 2016)).toMatchObject({ isRecorded: true, isPast: true });
    expect(read(null, "2015-12-31", 2016)).toBeNull();
  });

  it.each([0, -1, 9999, null])("does not use %s as the year the car was made", (made) => {
    expect(read(null, "1900-01-01", made)).toBeNull();
    expect(read("2026-09", "2026-08-31", made)).toEqual(estimate);
  });

  it("does not use year 0000", () => {
    expect(read("0000-05", "0000-06-01", null)).toBeNull();
  });

  it("counts whole months, so 29 February is no exception", () => {
    const leapDay = "2028-02-29";
    for (const recorded of ["2023-02-01", "2033-02-28"])
      expect(read(null, recorded, null, leapDay)).toMatchObject({ isRecorded: true });
    for (const recorded of ["2023-01-31", "2033-03-01"])
      expect(read(null, recorded, null, leapDay)).toBeNull();
  });
});
