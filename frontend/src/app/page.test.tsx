import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import Home from "./page";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const SAMPLE_AUDIT: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "YP17KRB",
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
    bodyArchetype: "unknown",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-14",
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2024-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2025-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2025-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
        {
          text: "Offside rear suspension arm bush worn",
          severity: "MINOR",
          zone: "rear_right_suspension",
        },
      ],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T11:30:00Z",
    },
  ],
  verification: {
    ulezCompliant: true,
    ulezReason: "EURO 6 petrol/hybrid meets UK ULEZ standard (Euro 4+).",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "live-production",
    motSource: "live",
  },
};

describe("Home (Page 1 v5.1 Idle & Active 40/60 Split Workspace)", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders a single main heading and the UK registration composer", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "What car are we checking today?",
    );
    expect(screen.getByLabelText("UK vehicle registration")).toBeInTheDocument();
    expect(screen.getByLabelText("Ask Kerbside a question")).toBeInTheDocument();
  });

  it("calls /api/v1/vehicles/audit, opens the 40/60 Active Split stage, and supports defect pins and 20% VAT toggles", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<Home />);

    fireEvent.change(screen.getByLabelText("UK vehicle registration"), {
      target: { value: "yp17 krb" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start vehicle check" }));

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "3D vehicle showroom stage" })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/vehicles/audit",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ registrationNumber: "YP17KRB" }),
      }),
    );

    expect(screen.getByText("Used 3 tools")).toBeInTheDocument();
    expect(screen.getByText("Verified vehicle verdict")).toBeInTheDocument();

    // Clicking pin #2 updates the docked detail tray below the car.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Inspect MOT defect 2: Offside rear suspension arm bush worn",
      }),
    );
    const tray = screen.getByLabelText("Vehicle detail tray");
    expect(tray).toHaveTextContent("Offside rear suspension arm bush worn");

    // Toggling the optional quote row updates 20% VAT math deterministically.
    expect(screen.getByText("£264.00")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Removed" }));
    expect(screen.getByText("£438.00")).toBeInTheDocument();

    // Going back to home preserves the checked registration in Recent checks.
    fireEvent.click(screen.getByRole("button", { name: "Back to home" }));
    expect(screen.getByRole("button", { name: "YP17KRB" })).toBeInTheDocument();
  });

  it("shows an accessible alert with retry when the backend returns 404", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "Vehicle registration not found in current provider." }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    render(<Home />);

    fireEvent.change(screen.getByLabelText("UK vehicle registration"), {
      target: { value: "ZZ99 ZZZ" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Start vehicle check" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Vehicle registration not found in current provider.",
      );
    });
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows guidance when submitted empty", () => {
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Start vehicle check" }));

    expect(screen.getByRole("status")).toHaveTextContent(
      "Enter a UK registration plate or a question to start a check.",
    );
  });

  it("switches workspace modes from the bottom pill dock", () => {
    render(<Home />);

    const quotesPill = screen.getByRole("button", { name: "Quotes" });
    fireEvent.click(quotesPill);

    expect(quotesPill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Ask Kerbside a question")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("20% VAT"),
    );
  });

  it("defaults to dark theme, toggles to light, and persists the choice", () => {
    render(<Home />);

    const [toggleButton] = screen.getAllByRole("button", { name: "Switch to light theme" });
    expect(toggleButton).toBeDefined();
    fireEvent.click(toggleButton!);

    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("kerbside-theme")).toBe("light");
  });

  it("moves focus into the mobile navigation drawer and closes on Escape", () => {
    render(<Home />);

    const menuButton = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(menuButton);

    const dialog = screen.getByRole("dialog", { name: "Mobile workspace navigation" });
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Mobile workspace navigation" })).toBeNull();
  });

  it("collapses and expands the desktop navigation sidebar", () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Collapse navigation sidebar" }));
    expect(screen.queryByRole("complementary", { name: "Workspace navigation" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Expand navigation sidebar" }));
    expect(screen.getByRole("complementary", { name: "Workspace navigation" })).toBeInTheDocument();
  });
});
