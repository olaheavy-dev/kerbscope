import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportCardPage } from "@/components/ReportCardPage";
import { saveCard } from "@/lib/reportCard/save";
import { VehicleAuditError, fetchVehicleAudit } from "@/lib/vehicles/auditClient";

vi.mock("@/assets/recovery-car.webp", () => ({
  default: { src: "/recovery-car.webp", width: 1280, height: 720 },
}));
vi.mock("@/lib/reportCard/save", () => ({ saveCard: vi.fn() }));
vi.mock("@/lib/vehicles/auditClient", async (original) => ({
  ...(await original<typeof import("@/lib/vehicles/auditClient")>()),
  fetchVehicleAudit: vi.fn(),
}));

const AUDIT = {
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
    taxDueDate: null,
    motExpiryDate: null,
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: null,
  },
  motHistory: [],
  motHistoryRead: true,
  verification: {
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 0,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
};
const save = vi.mocked(saveCard);

beforeEach(() => vi.mocked(fetchVehicleAudit).mockResolvedValue(AUDIT));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("ReportCardPage", () => {
  it("hides the number plate until the person shows it, on the page and in the file", async () => {
    render(<ReportCardPage registration="yp17kri" />);
    const picture = await screen.findByRole("button", { name: "Save as a picture" });
    expect(document.body).not.toHaveTextContent("YP17");
    fireEvent.click(picture);
    await screen.findByText(/^Your card is ready/);
    expect(save).toHaveBeenLastCalledWith(expect.anything(), "png", false);

    fireEvent.click(screen.getByRole("checkbox", { name: "Show the number plate" }));
    expect(screen.getByText("YP17 KRI")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save as a PDF" }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.anything(), "pdf", true));
  });

  it("makes one file at a time, and says when it could not", async () => {
    let fail = () => {};
    save.mockReturnValueOnce(new Promise((_, reject) => (fail = () => reject(new Error("no")))));
    render(<ReportCardPage registration="YP17KRI" />);
    const button = await screen.findByRole("button", { name: "Save as a PDF" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    fail();
    expect(await screen.findByText(/^We could not make the card/)).toBeVisible();
  });

  it("goes back to the car, and says when the plate is wrong", async () => {
    vi.mocked(fetchVehicleAudit).mockRejectedValue(new VehicleAuditError("No car found.", 404));
    render(<ReportCardPage registration="AA11AAA" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No car found.");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to the car" })).toHaveAttribute(
      "href",
      "/cases/AA11AAA",
    );
  });
});
