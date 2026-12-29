import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ViewingChecklist } from "@/components/chat/ViewingChecklist";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const INSURED = "You are insured to drive it, before a test drive.";
const car = (motStatus: string, text = "Nearside front tyre worn close to legal limit") =>
  ({
    vehicle: {
      registrationNumber: "YP17KRI",
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      taxStatus: "Taxed",
      motStatus,
      motExpiryDate: "2999-01-01",
      dateOfLastV5CIssued: null,
      monthOfFirstRegistration: "2017-03",
    },
    motHistory: [
      {
        testNumber: "1",
        completedDate: "2026-03-14",
        result: "PASSED",
        odometerMiles: 100,
        odometerUnit: "mi",
        odometerAvailable: true,
        completedAtUtc: null,
        expiryDate: "2999-01-01",
        defects: [{ text, severity: "ADVISORY", zone: "unknown" }],
      },
    ],
    verification: { clockingDetected: false, clockingFlags: [], ulezCompliant: true },
    provenance: { vehicleSource: "mock", motSource: "mock" },
  }) as unknown as VehicleAuditResponse;

beforeEach(() => window.localStorage.clear());

describe("the viewing checklist", () => {
  it("keeps the insurance check in view, and closes the other checks for any car", () => {
    render(<ViewingChecklist audit={car("Valid")} />);
    const others = screen.getByText("Other checks for any car (4)").closest("details")!;
    expect(others.open).toBe(false);
    expect(within(others).getAllByRole("checkbox", { hidden: true })).toHaveLength(4);
    const insured = screen.getByRole("checkbox", { name: INSURED });
    expect(others).not.toContainElement(insured);
  });

  it("counts a tick in the closed row", () => {
    render(<ViewingChecklist audit={car("Valid")} />);
    const all = screen.getAllByRole("checkbox", { hidden: true }).length;
    fireEvent.click(screen.getByText("Other checks for any car (4)"));
    fireEvent.click(
      screen.getByRole("checkbox", { name: "The engine is cold before you start it." }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(`1 of ${all} done.`);
  });

  it("says nothing of a test drive for a car that must not be driven", () => {
    render(<ViewingChecklist audit={car("Not valid")} />);
    expect(screen.queryByText(INSURED)).toBeNull();
    expect(screen.getByText("Checks for any car (4)").closest("details")!.open).toBe(false);
    expect(screen.getByRole("list", { name: "For this car" })).toHaveTextContent(/MOT/);
  });

  it("writes an item with no short name once", () => {
    const words = "Something that no list of names has";
    const { container } = render(<ViewingChecklist audit={car("Valid", words)} />);
    expect(container.textContent!.split(words)).toHaveLength(2);
  });
});
