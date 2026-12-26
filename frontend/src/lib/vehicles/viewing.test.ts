import { beforeEach, describe, expect, it, vi } from "vitest";

import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { newLogbook, readTicks, saveTicks, viewingChecks } from "@/lib/vehicles/viewing";

const vehicle = (
  dateOfLastV5CIssued: string | null,
  monthOfFirstRegistration: string | null = "2017-03",
) => ({ dateOfLastV5CIssued, monthOfFirstRegistration }) as VehicleAuditResponse["vehicle"];

describe("a new logbook", () => {
  it.each([
    ["2026-12-02", "2026-12-26", "2026-12-02"],
    ["2026-09-26", "2026-12-26", "2026-09-26"],
    ["2026-09-25", "2026-12-26", null],
    ["2027-02-28", "2027-05-31", "2027-02-28"],
    ["2026-12-27", "2026-12-26", null],
    ["soon", "2026-12-26", null],
  ])("issued on %s, seen on %s", (issued, today, expected) =>
    expect(newLogbook(vehicle(issued), today)).toBe(expected),
  );

  it("is not news for a car that is new itself", () => {
    expect(newLogbook(vehicle("2026-12-02", "2026-11"), "2026-12-26")).toBeNull();
    expect(newLogbook(vehicle("2026-12-02", null), "2026-12-26")).toBe("2026-12-02");
    expect(newLogbook(vehicle(null), "2026-12-26")).toBeNull();
  });
});

const audit = (
  defects: [text: string, severity: string, zone: string][],
  odometerAvailable = true,
) =>
  ({
    motHistory: [
      {
        completedDate: "2026-03-14",
        result: "PASSED",
        odometerMiles: 54120,
        odometerAvailable,
        defects: defects.map(([text, severity, zone]) => ({ text, severity, zone })),
      },
    ],
  }) as unknown as VehicleAuditResponse;

describe("the viewing checklist", () => {
  it("starts with this car's own MOT, one line for each kind of part", () => {
    const { own } = viewingChecks(
      audit([
        ["Nearside rear tyre worn close to legal limit", "ADVISORY", "rear_left_tyre"],
        ["Offside rear tyre worn close to legal limit", "ADVISORY", "rear_right_tyre"],
        ["Offside front tyre replaced", "PRS", "front_right_tyre"],
        ["Seat belt slightly frayed", "ADVISORY", "interior"],
      ]),
      true,
    );
    expect(own.map(({ why }) => why)).toEqual([
      "On the last MOT: Rear left tyre close to the legal limit; Rear right tyre close to the legal limit.",
      "On the last MOT: Seat belt slightly frayed.",
      "That was the reading at the MOT on 14 March 2026.",
    ]);
    expect(own.at(-1)?.text).toBe("The dial shows 54,120 miles or more.");
  });

  it.each([
    [
      "a dangerous item",
      [["Offside front tyre has ply or cords exposed", "DANGEROUS", "front_right_tyre"]],
      true,
    ],
    ["no valid MOT", [], false],
  ] as [string, [string, string, string][], boolean][])(
    "never says to drive a car with %s",
    (_, more, isMotValid) => {
      const { own } = viewingChecks(
        audit([
          ["Nearside front brake disc worn", "ADVISORY", "front_left_brake"],
          ["Nearside front coil spring corroded", "ADVISORY", "front_left_suspension"],
          ...more,
        ]),
        isMotValid,
      );
      expect(own.filter(({ text }) => text.startsWith("Do not drive it yet."))).toHaveLength(2);
      expect(JSON.stringify(own)).not.toMatch(/quiet road|rough road/);
    },
  );

  it("has only the general checks when there is no record", () => {
    const { own, any } = viewingChecks(audit([], false), true);
    expect(own).toEqual([]);
    expect(any).toHaveLength(4);
  });
});

describe("the ticks", () => {
  beforeEach(() => window.localStorage.clear());

  it("stay for each car, and go when the last one is taken away", () => {
    expect(saveTicks("YP17 KRI", ["vin"])).toBe(true);
    saveTicks("LD21 VWI", ["cold"]);
    expect(readTicks("yp17kri")).toEqual(["vin"]);
    saveTicks("YP17 KRI", []);
    saveTicks("LD21 VWI", []);
    expect(window.localStorage).toHaveLength(0);
  });

  it("are kept for the last 10 cars", () => {
    for (let car = 0; car < 11; car++) saveTicks(`CAR${car}`, ["vin"]);
    expect(readTicks("CAR0")).toEqual([]);
    expect(readTicks("CAR10")).toEqual(["vin"]);
  });

  it("never break the page", () => {
    for (const saved of ["not json", "[1]", "null", '{"YP17KRI":5}']) {
      window.localStorage.setItem("kerbscope-viewing", saved);
      expect(readTicks("YP17KRI")).toEqual([]);
    }
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    expect(saveTicks("YP17KRI", ["vin"])).toBe(false);
    setItem.mockRestore();
  });
});
