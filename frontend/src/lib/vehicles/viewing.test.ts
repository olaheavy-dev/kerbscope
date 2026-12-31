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
      null,
    );
    expect(own.map(({ why }) => why)).toEqual([
      "On the last MOT: Rear left tyre close to the legal limit; Rear right tyre close to the legal limit.",
      "It is on the last MOT.",
      "That was the reading at the MOT on 14 March 2026.",
    ]);
    expect(own[1]?.text).toBe("Ask to see this: Seat belt slightly frayed.");
    expect(own.at(-1)?.text).toBe("The dial shows 54,120 miles or more.");
  });

  it("gives the higher reading too when the mileage went down", () => {
    const dropped = audit([], true);
    const reading = (completedDate: string, odometerMiles: number) => ({
      ...dropped.motHistory[0]!,
      completedDate,
      odometerMiles,
      odometerAvailable: true,
    });
    dropped.motHistory = [reading("2024-06-20", 82_400), reading("2026-06-20", 58_900)];
    dropped.verification = { ...dropped.verification, clockingDetected: true };
    expect(viewingChecks(dropped, null).own.at(-1)).toMatchObject({
      text: "The dial shows 58,900 miles or more.",
      why: "That was the reading on 20 June 2026. An earlier MOT recorded 82,400 miles.",
    });
  });

  const BOTH: [string, string, string][] = [
    ["Nearside front brake disc worn", "ADVISORY", "front_left_brake"],
    ["Nearside front coil spring corroded", "ADVISORY", "front_left_suspension"],
  ];

  it.each(["faults", "recall", "no-mot", "mot-unclear", "not-taxed", "tax-unclear"] as const)(
    "says first why the car must not be driven yet: %s",
    (reason) => {
      const { own, any } = viewingChecks(audit(BOTH), reason);
      expect(own[0]!.text).toMatch(/^(?:Do not drive it .*|Check that .* before you drive it\.)$/);
      expect(JSON.stringify([own, any])).not.toMatch(/quiet road|rough road|test drive/);
      // A tick for "brake firmly" must never sit beside other advice later.
      const driven = viewingChecks(audit(BOTH), null);
      const known = driven.own.filter(({ text }) => /road/.test(text)).map(({ id }) => id);
      expect(known).toHaveLength(2);
      expect(own.map(({ id }) => id)).not.toEqual(expect.arrayContaining([known[0]]));
    },
  );

  it("asks for insurance before a test drive", () => {
    expect(viewingChecks(audit(BOTH), null).any[0]!.text).toMatch(/^You are insured/);
  });

  it("names each item with no part, and keeps the record's words out of the ids", () => {
    const belt: [string, string, string] = ["Seat belt slightly frayed", "ADVISORY", "interior"];
    const { own } = viewingChecks(audit([belt, belt]), null);
    expect(own[0]!.text).toBe("Ask to see this: Seat belt slightly frayed.");
    expect(new Set(own.map(({ id }) => id)).size).toBe(own.length);
    expect(own.map(({ id }) => id).join()).not.toMatch(/\s|frayed/i);
  });

  it("has only the general checks when there is no record", () => {
    const { own, any } = viewingChecks(audit([], false), null);
    expect(own).toEqual([]);
    expect(any).toHaveLength(5);
  });

  // GOV.UK: "Check the vehicle identification number and engine number. Make sure these match the details on the log book."
  it("asks for both numbers that GOV.UK names, and says what each one is", () => {
    const { any } = viewingChecks(audit([], false), null);
    const numbers = any.filter(({ text }) => /VIN|engine number/.test(text));
    expect(numbers).toEqual([
      {
        id: "vin-and-engine",
        text: "The VIN and the engine number match the logbook.",
        why: "The VIN is the car's own number, stamped on its body. The engine number is the engine's own number.",
      },
    ]);
    // A tick from before was for the VIN alone, so it does not count for both.
    expect(any.map(({ id }) => id)).not.toContain("vin");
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
    // They outlive the window, but not the page.
    expect(readTicks("YP17KRI")).toEqual(["vin"]);
    setItem.mockRestore();
    saveTicks("YP17KRI", []);
  });
});
