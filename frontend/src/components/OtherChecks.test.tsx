import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { OtherChecks, sourceNote } from "@/components/OtherChecks";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const NOW = new Date("2026-12-25T12:00:00Z");
const PASS: MotTestRecord = {
  testNumber: "1",
  completedDate: "2026-03-14",
  result: "PASSED",
  odometerMiles: 1,
  defects: [],
  expiryDate: "2027-03-13",
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
};
function car(
  vehicle: Partial<VehicleAuditResponse["vehicle"]> = {},
  motHistory: MotTestRecord[] = [PASS],
): VehicleAuditResponse {
  return {
    vehicle: {
      registrationNumber: "AB12CDE",
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      colour: "BLUE",
      fuelType: "PETROL",
      engineCapacityCc: null,
      co2Emissions: null,
      euroStatus: "EURO 6",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
      taxDueDate: "2027-03-01",
      motExpiryDate: "2027-03-13",
      dateOfLastV5CIssued: null,
      markedForExport: false,
      monthOfFirstRegistration: null,
      ...vehicle,
    },
    motHistory,
    motHistoryRead: true,
    verification: {
      ulezStatus: "Compliant",
      ulezCompliant: true,
      ulezReason: "",
      clockingDetected: false,
      clockingFlags: [],
      averageAnnualMiles: 0,
    },
    provenance: { vehicleSource: "live-production", motSource: "live" },
  };
}

describe("sourceNote", () => {
  const fetchedAtUtc = "2026-12-25T09:15:00Z";
  const both = "From live DVLA and DVSA records, fetched today, 9:15am.";
  const dvlaOnly =
    "From live DVLA records, fetched today, 9:15am. MOT history could not be checked.";
  it.each([
    ["live-production", "live", true, both],
    ["live-production", "live", false, dvlaOnly],
    ["live-production", "unavailable", false, dvlaOnly],
    ["mock", "mock", true, "Sample data, not a real car."],
    ["live-uat", "live", true, "Some records are test data or were not available."],
  ])("describes %s and %s records, history read: %s", (vehicleSource, motSource, read, note) => {
    const audit = {
      ...car({}, read ? [PASS] : []),
      motHistoryRead: read,
      provenance: { vehicleSource, motSource, fetchedAtUtc },
    };
    expect(sourceNote(audit, NOW)).toBe(note);
  });
});

describe("OtherChecks", () => {
  const FAIL = { ...PASS, completedDate: "2026-12-01", result: "FAILED", expiryDate: null };
  it.each([
    ["a valid MOT", car(), "clear", "MOT is validUntil 13 March 2027."],
    [
      "a pass that DVLA's date is behind",
      car({ motExpiryDate: "2026-12-20" }),
      "clear",
      "MOT is validUntil 13 March 2027.",
    ],
    [
      "a pass that DVLA does not know about",
      car({ motStatus: "Not valid" }),
      "attention",
      "DVLA and DVSA disagree about the MOT",
    ],
    ["an expired MOT", car({ motStatus: "Not valid" }, []), "warning", "The MOT is not valid"],
    [
      "a fail with time left on the old MOT",
      car({}, [PASS, FAIL]),
      "attention",
      "The latest MOT was a failDVLA still says that an MOT is valid, until 13 March 2027.",
    ],
    [
      "a status that DVLA does not have",
      car({ motStatus: "No details held by DVLA", motExpiryDate: null }, []),
      "neutral",
      "MOT status not known",
    ],
    [
      "tax that is paid, and that it stays with the seller",
      car(),
      "clear",
      "TaxedTax is due on 1 March 2027.The tax does not come with the car, so you must tax it before you drive it.",
    ],
    [
      "tax with no date",
      car({ taxDueDate: null }),
      "clear",
      "TaxedThe tax does not come with the car, so you must tax it before you drive it.",
    ],
    [
      "a tax date that has passed",
      car({ taxDueDate: "2026-12-01" }),
      "attention",
      "TaxedTax was due on 1 December 2026.The tax does not come with the car, so you must tax it before you drive it.",
    ],
    ["SORN", car({ taxStatus: "SORN" }), "attention", "Off the road (SORN)"],
    ["no tax", car({ taxStatus: "Untaxed" }), "attention", "Not taxed"],
    ["an unknown tax status", car({ taxStatus: "Unknown" }), "neutral", "Tax status not known"],
  ])("shows %s", (_, audit, tone, text) => {
    render(<OtherChecks audit={audit} today="2026-12-25" />);
    const row = within(screen.getByRole("list"))
      .getAllByRole("listitem")
      .find((item) => item.textContent === text);
    expect(row).toHaveAttribute("data-tone", tone);
  });
});
