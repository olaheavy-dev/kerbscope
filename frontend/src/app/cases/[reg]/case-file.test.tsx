import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/browser";
import { VehicleCaseFileClient } from "@/components/VehicleCaseFileClient";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

const CLEAN_AUDIT: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "YP17KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "BLUE",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-13",
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2025-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
      ],
      expiryDate: "2027-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2026-03-14T11:30:00Z",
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
    vehicleSource: "mock",
    motSource: "mock",
  },
};

const CLOCKED_AUDIT: VehicleAuditResponse = {
  ...CLEAN_AUDIT,
  vehicle: {
    ...CLEAN_AUDIT.vehicle,
    registrationNumber: "MK15CLI",
    make: "VAUXHALL",
    model: "INSIGNIA",
    yearOfManufacture: 2015,
    fuelType: "DIESEL",
    euroStatus: "EURO 5",
    bodyArchetype: "saloon",
    motStatus: "Not valid",
    motExpiryDate: "2025-04-30",
  },
  motHistory: [
    {
      testNumber: "2001",
      completedDate: "2024-05-01",
      result: "PASSED",
      odometerMiles: 98500,
      defects: [],
      expiryDate: "2025-04-30",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-05-01T09:00:00Z",
    },
    {
      testNumber: "2002",
      completedDate: "2025-05-01",
      result: "FAILED",
      odometerMiles: 75000,
      defects: [
        {
          text: "Offside outer sill excessively corroded within prescribed area",
          severity: "MAJOR",
          zone: "chassis_underbody",
        },
      ],
      expiryDate: null,
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-05-01T14:00:00Z",
    },
  ],
  verification: {
    ulezStatus: "NotCompliant",
    ulezCompliant: false,
    ulezReason: "EURO 5 diesel does not meet UK ULEZ standard (Euro 6 required).",
    clockingDetected: true,
    clockingFlags: ["Odometer dropped by 23,500 miles between 2024-05-01 and 2025-05-01."],
    averageAnnualMiles: 0,
  },
};

beforeEach(() => {
  // The answers compare dates with today, so only the date is fixed.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  pushMock.mockReset();
});

describe("VehicleCaseFileClient (Page 2)", () => {
  it("renders clean vehicle case file, switches archetypes and camera angles, and inspects defects", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(CLEAN_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<VehicleCaseFileClient registration="YP17 KRI" />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "2017 Ford Fiesta" })).toBeInTheDocument();
    });

    const answer = screen.getByRole("region", { name: /^Worth a look/ });
    expect(answer).toHaveAttribute("data-tone", "attention");
    expect(answer).toHaveTextContent("Worth a look, but ask about 1 thing from the last MOT");
    expect(answer).toHaveTextContent("The latest MOT (14 March 2026) recorded 1 item.");
    const notChecked = screen.getByRole("region", { name: "What we did not check" });
    expect(notChecked).toHaveTextContent(/Money owed on it.*Stolen or written off/);
    expect(screen.getByText(/Sample data, not a real car/)).toBeInTheDocument();
    // Words for people who build the site, not for people who buy cars.
    expect(document.body.textContent).not.toMatch(/JEV odometer|ledger|3\/4|Durable|archetype/i);

    const suvButton = screen.getByRole("button", { name: "SUV" });
    fireEvent.click(suvButton);
    expect(suvButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("stage-visual-hero-cutout")).toHaveAttribute("data-archetype", "SUV");
    expect(screen.getByTestId("stage-visual-hero-cutout")).toHaveAttribute("data-view", "hero");

    const xrayButton = screen.getByRole("button", { name: "Underneath" });
    fireEvent.click(xrayButton);
    expect(xrayButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("stage-visual-schematic")).toHaveAttribute("data-view", "underbody");

    expect(screen.getByText(/Shown as: SUV/)).toBeInTheDocument();
    expect(
      within(screen.getByRole("main")).getByText("Open Government Licence v3.0"),
    ).toBeInTheDocument();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copied = writeText.mock.calls[0]?.[0] as string;
    expect(copied).not.toMatch(/mock|live-production/);
    expect(copied).toContain("Sample data, not a real car.");
    expect(copied).toContain(
      "Worth a look, but ask about 1 thing from the last MOT\n- The latest MOT",
    );
    expect(copied).toContain("We did not check for money owed on the car, theft or write-offs.");
    expect(copied).toContain("Odometer check: No mileage drop found");
    expect(screen.getAllByRole("status")[0]).toHaveTextContent(/^Worth a look/);
  });

  async function renderCase(audit: VehicleAuditResponse) {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(audit), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    await screen.findByRole("heading", { name: "2017 Ford Fiesta" });
  }

  async function copiedCaseSummary() {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    return writeText.mock.calls[0]?.[0] as string;
  }

  it.each(["Unknown", undefined] as const)(
    "shows an unknown ULEZ status neutrally (API status %s)",
    async (ulezStatus) => {
      await renderCase({
        ...CLEAN_AUDIT,
        vehicle: { ...CLEAN_AUDIT.vehicle, euroStatus: "Unknown" },
        verification: {
          ...CLEAN_AUDIT.verification,
          ulezStatus,
          ulezCompliant: false,
          ulezReason: "Euro emissions status is not recorded by DVLA.",
        },
      });

      const answer = screen.getByRole("region", { name: /^Worth a look/ });
      expect(answer).toHaveTextContent(
        ulezStatus
          ? "The ULEZ status is not known. Euro emissions status is not recorded by DVLA."
          : "The ULEZ status is not known.",
      );
      expect(answer).not.toHaveTextContent("does not meet");
      expect(screen.getByText("ULEZ not known").closest("li")).toHaveAttribute(
        "data-tone",
        "neutral",
      );
      expect(await copiedCaseSummary()).toContain("ULEZ: Unknown (check via TfL)");
    },
  );

  it("says mileage could not be checked when no MOT history was read", async () => {
    await renderCase({ ...CLEAN_AUDIT, motHistory: [], motHistoryRead: false });

    expect(screen.getByRole("region", { name: /^We cannot answer yet/ })).toHaveAttribute(
      "data-tone",
      "neutral",
    );
    expect(screen.getByRole("region", { name: "Mileage" })).toHaveTextContent(
      "Mileage could not be checked because no MOT history was available.",
    );
    expect(screen.getByRole("region", { name: "MOT history" })).toHaveTextContent(
      "MOT history could not be checked.",
    );
    expect(screen.queryByText(/No faults are recorded|There are no MOT tests/)).toBeNull();

    const copied = await copiedCaseSummary();
    expect(copied).toContain("Odometer check: Mileage could not be checked");
    expect(copied).toContain("MOT tests on file: Not checked");
  });

  it("says to walk away when the mileage went down, and still lists the other problems", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify(CLOCKED_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<VehicleCaseFileClient registration="MK15CLI" />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "2015 Vauxhall Insignia" })).toBeInTheDocument();
    });

    const warning = screen.getByRole("region", {
      name: "Walk away unless the seller can explain the mileage",
    });
    expect(warning).toHaveAttribute("data-tone", "warning");
    expect(warning).toHaveTextContent(
      "Odometer dropped by 23,500 miles between 1 May 2024 and 1 May 2025.",
    );
    expect(warning).toHaveTextContent("a changed dial or a typing mistake");
    expect(warning).toHaveTextContent("recorded 1 item.");
    expect(screen.getByText("Does not meet the ULEZ standard").closest("li")).toHaveAttribute(
      "data-tone",
      "warning",
    );
    expect(warning).toHaveTextContent("EURO 5 diesel does not meet UK ULEZ standard");
    expect(screen.getByRole("region", { name: "Mileage" })).toHaveTextContent(
      "The mileage went down",
    );
  });

  it("shows a pass as a pass and a fail as a fail, and keeps a chosen pin red", async () => {
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify(CLOCKED_AUDIT), { status: 200 }),
    );
    render(<VehicleCaseFileClient registration="MK15CLI" />);

    expect(await screen.findByText("Failed")).toHaveClass("text-status-danger");
    expect(screen.getByText("Passed")).toHaveClass("text-accent-primary");
    const pin = screen.getByRole("button", { name: /Inspect MOT defect 1, major/ });
    expect(pin).toHaveAttribute("aria-pressed", "true");
    expect(pin).toHaveClass("bg-status-danger");
  });

  const defect = (text: string, severity: string, zone: string) => ({ text, severity, zone });

  function withFaults(...tests: ReturnType<typeof defect>[][]): VehicleAuditResponse {
    return {
      ...CLEAN_AUDIT,
      motHistory: CLEAN_AUDIT.motHistory.map((test, index) => ({
        ...test,
        defects: tests[index] ?? [],
      })),
    };
  }

  it("opens one fault card at a time, and a pin and its card choose each other", async () => {
    const tyre = defect("Offside rear tyre worn", "DANGEROUS", "rear_right_tyre");
    await renderCase(
      withFaults(
        [tyre, defect("An older fault", "MAJOR", "engine_bay")],
        [defect("Nearside front brake disc worn", "ADVISORY", "front_left_brake"), tyre],
      ),
    );

    const list = screen.getByRole("region", { name: "2 things on the last MOT" });
    const brakeCard = within(list).getByRole("button", { name: /^1\. Nearside front brake disc/ });
    const tyreCard = within(list).getByRole("button", { name: /^2\. Offside rear tyre worn/ });
    expect(within(list).queryByText(/An older fault/)).toBeNull();
    expect(brakeCard).toHaveAttribute("aria-expanded", "true");
    expect(tyreCard).toHaveAttribute("aria-expanded", "false");

    const tyrePin = screen.getByRole("button", { name: /Inspect MOT defect 2, dangerous/ });
    fireEvent.click(tyrePin);
    expect(brakeCard).toHaveAttribute("aria-expanded", "false");
    expect(tyreCard).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/Item 2 is open in the list/)).toHaveRole("status");
    const more = document.getElementById(tyreCard.getAttribute("aria-controls")!)!;
    expect(more).toBeVisible();
    expect(more).toHaveTextContent("It must be repaired before anyone drives it.");
    expect(more).toHaveTextContent("Also recorded on 14 March 2025.");
    expect(more).toHaveTextContent("Has this been put right since 14 March 2026");
    expect(more).toHaveTextContent("Rear right, as you sit in the car facing forwards.");
    expect(list).not.toHaveTextContent(/not repaired/);

    const brakePin = screen.getByRole("button", { name: /Inspect MOT defect 1, advisory/ });
    fireEvent.click(brakeCard);
    expect(brakePin).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(brakeCard);
    expect(brakeCard).toHaveAttribute("aria-expanded", "false");
    expect(brakePin).toHaveAttribute("aria-pressed", "false");
  });

  it("lists every fault, and says when only some are marked on the car", async () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      defect(`Fault number ${index + 1}`, "ADVISORY", "engine_bay"),
    );
    await renderCase(withFaults([], many));
    const list = screen.getByRole("region", { name: "8 things on the last MOT" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(8);
    expect(screen.getAllByRole("button", { name: /Inspect MOT defect/ })).toHaveLength(6);
    expect(list).toHaveTextContent("Only the first 6 have a number on or beside the car.");
  });

  it.each([
    [
      "nothing on the latest test",
      withFaults([], []),
      /passed on 14 March 2026, with no faults and nothing to watch/,
    ],
    [
      "no tests",
      { ...CLEAN_AUDIT, motHistory: [], motHistoryRead: true },
      /There are no MOT tests on record/,
    ],
    [
      "history not read",
      { ...CLEAN_AUDIT, motHistory: [], motHistoryRead: false },
      /MOT history could not be checked/,
    ],
  ])("says why there are no fault cards: %s", async (_case, audit, message) => {
    await renderCase(audit);
    expect(screen.getByRole("region", { name: "The last MOT" })).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: /Inspect MOT defect/ })).toBeNull();
  });

  it("never says a car had no faults when the record is a fail, is unclear, or has another test that day", async () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    const show = async (...motHistory: VehicleAuditResponse["motHistory"]) => {
      await renderCase({ ...CLEAN_AUDIT, motHistory });
      const text = screen.getByRole("region", { name: "The last MOT" }).textContent;
      cleanup();
      return text;
    };
    const none = { ...latest!, defects: [] };
    expect(await show(first!, { ...none, result: "FAILED" })).toMatch(/was a fail, but the record/);
    expect(await show(first!, { ...none, result: "ABANDONED" })).toMatch(/lists no faults\.$/);
    expect(await show({ ...latest!, testNumber: "am" }, none)).toMatch(
      /another test that day does/,
    );
  });

  it("shows what a failed test listed on the same day, and the tester's notes, apart from the faults", async () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    await renderCase({
      ...CLEAN_AUDIT,
      motHistory: [
        first!,
        {
          ...latest!,
          testNumber: "am",
          result: "FAILED",
          defects: [
            defect("Offside rear stop lamp not working (4.3.1 (a) (ii))", "MAJOR", "rear_lights"),
          ],
        },
        {
          ...latest!,
          defects: [
            defect("Brake worn", "ADVISORY", "front_brakes"),
            { ...defect("Undertray fitted", "ADVISORY", "general"), note: "PartNotSeen" },
          ],
        },
      ],
    });
    const list = screen.getByRole("region", { name: "1 thing on the last MOT" });
    expect(list).toHaveTextContent(
      "On the failed test earlier that day" +
        "The later pass does not list these. The record does not say what was done, so ask to see the bill." +
        "Offside rear stop lamp not workingMajor",
    );
    expect(list).toHaveTextContent(
      "Notes from the testerThese are not faults.Undertray fittedThe tester could not see this part.",
    );
    expect(within(list).queryByRole("button", { name: /Undertray|stop lamp/ })).toBeNull();
  });

  it("shows a fail from a few days before the pass, with both dates", async () => {
    const [, latest] = CLEAN_AUDIT.motHistory;
    await renderCase({
      ...CLEAN_AUDIT,
      motHistory: [
        {
          ...latest!,
          testNumber: "am",
          completedDate: "2026-03-12",
          result: "FAILED",
          defects: [defect("Nearside rear sill corroded", "MAJOR", "chassis_underbody")],
        },
        { ...latest!, defects: [] },
      ],
    });
    const list = screen.getByRole("region", { name: "The last MOT" });
    expect(list).toHaveTextContent("The pass on 14 March 2026 lists no faults.");
    expect(list).toHaveTextContent("On the failed test on 12 March 2026");
    expect(list).toHaveTextContent("Nearside rear sill corrodedMajor");
    expect(list).not.toHaveTextContent("nothing to watch");
  });

  it("says which failed test each fault came from when there were two", async () => {
    const [, latest] = CLEAN_AUDIT.motHistory;
    const failed = (completedDate: string, text: string) => ({
      ...latest!,
      testNumber: completedDate,
      completedDate,
      result: "FAILED",
      defects: [defect(text, "MAJOR", "front_brakes")],
    });
    await renderCase({
      ...CLEAN_AUDIT,
      motHistory: [
        failed("2026-03-02", "Front brake disc worn"),
        failed("2026-03-12", "Front brake pads worn"),
        { ...latest!, defects: [] },
      ],
    });
    const list = screen.getByRole("region", { name: "The last MOT" });
    expect(list).toHaveTextContent("On the failed tests on 2 March 2026 and 12 March 2026");
    expect(list).toHaveTextContent("Front brake pads wornMajor, 12 March 2026");
    expect(list).toHaveTextContent("Front brake disc wornMajor, 2 March 2026");
  });

  it("links an estimated ULEZ status to TfL's checker, and shows no warning colour", async () => {
    const ulezReason = "Probably meets the ULEZ standard, based on its age. Check with TfL.";
    await renderCase({
      ...CLEAN_AUDIT,
      verification: {
        ...CLEAN_AUDIT.verification,
        ulezStatus: "ProbablyCompliant",
        ulezCompliant: false,
        ulezReason,
      },
    });
    expect(screen.getByText("ULEZ: an estimate").closest("li")).toHaveAttribute(
      "data-tone",
      "neutral",
    );
    expect(screen.getByRole("link", { name: "Check this car on TfL's website" })).toHaveAttribute(
      "href",
      "https://tfl.gov.uk/modes/driving/check-your-vehicle/",
    );
    expect(await copiedCaseSummary()).toContain(`ULEZ: Probably compliant (${ulezReason})`);
  });

  it("keeps the records closed, says when they were fetched, and copies the questions", async () => {
    await renderCase({
      ...CLEAN_AUDIT,
      provenance: {
        vehicleSource: "live-production",
        motSource: "live",
        fetchedAtUtc: "2026-03-20T09:15:00Z",
      },
    });
    expect(
      screen.getByText("From live DVLA and DVSA records, fetched 20 March 2026, 9:15am."),
    ).toBeInTheDocument();
    for (const name of ["MOT history", "Mileage", "Car details"]) {
      expect(screen.getByRole("region", { name }).querySelector("details")).not.toHaveAttribute(
        "open",
      );
    }
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy the questions" }));
    expect(await screen.findByText("Questions copied")).toBeInTheDocument();
    expect(writeText.mock.calls[0]![0]).toBe(
      [
        "- The MOT on 14 March 2026 recorded: Nearside front brake disc worn, pitted or scored. Has this been checked or put right?",
        "- Is any finance still owed on the car?",
        "- Can I see the logbook (V5C) and the bills for any work?",
      ].join("\n"),
    );
  });

  it("says so when the browser refuses to copy", async () => {
    await renderCase(CLEAN_AUDIT);
    const writeText = vi.fn().mockRejectedValue(new Error("refused"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy the questions" }));
    expect(await screen.findByText("Could not copy. Select the text instead.")).toBeInTheDocument();
  });

  it("counts an item fixed during the test, and opens the first one that is still open", async () => {
    await renderCase(
      withFaults(
        [],
        [
          defect("Headlamp aim low", "PRS", "front_lights"),
          defect("Brake worn", "ADVISORY", "front_brakes"),
        ],
      ),
    );
    const list = screen.getByRole("region", {
      name: "2 things on the last MOT, 1 fixed during the test",
    });
    expect(within(list).getByRole("button", { name: /^2\. Brake worn/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("says when DVLA knows about a newer MOT", async () => {
    const audit = withFaults([], [defect("Brake worn", "ADVISORY", "front_brakes")]);
    await renderCase({ ...audit, vehicle: { ...audit.vehicle, motExpiryDate: "2028-03-13" } });
    expect(
      screen.getByRole("region", { name: "1 thing on the last MOT we could read" }),
    ).toBeInTheDocument();
  });

  it("gives points for the price talk, with the test date and no amount", async () => {
    await renderCase(CLEAN_AUDIT);
    const points = screen.getByRole("region", { name: "When you talk about the price" });
    expect(within(points).getByRole("listitem")).toHaveTextContent(
      "Nearside front brake disc worn, pitted or scoredAdvisory. Recorded at the MOT on 14 March 2026.",
    );
    expect(points).not.toHaveTextContent("£");
    expect(points).toHaveTextContent("We do not suggest an amount");
  });

  it("shows no price points for a car with nothing recorded", async () => {
    await renderCase(withFaults([], []));
    expect(screen.queryByText("When you talk about the price")).toBeNull();
    expect(
      screen.getByText(/The latest MOT we could read has no minor faults/),
    ).toBeInTheDocument();
  });

  it("says when the next MOT is due, what to look at first, and what the list is not", async () => {
    await renderCase(CLEAN_AUDIT);
    const box = screen.getByRole("heading", { name: "Before the next MOT" }).closest("details")!;
    expect(box).not.toHaveAttribute("open");
    expect(box).toHaveTextContent(
      "The next MOT is due by 13 March 2027. 1 thing to have looked at.",
    );
    expect(within(box).getByRole("listitem")).toHaveTextContent("Nearside front brake disc worn");
    expect(box).toHaveTextContent("It is not a full inspection");
  });

  it("puts a serious fault first in the price talk, and never leaves it out of the MOT box", async () => {
    await renderCase(withFaults([], [defect("Brake pipe leaking", "DANGEROUS", "front_brakes")]));
    const points = screen.getByRole("region", { name: "When you talk about the price" });
    expect(points).toHaveTextContent("fixed before you buy, whatever the price");
    const box = screen.getByRole("heading", { name: "Before the next MOT" }).closest("details")!;
    expect(box).toHaveTextContent("That MOT also recorded 1 other fault");
  });

  it("does not call an MOT valid when DVLA's date has passed and the last result is unknown", async () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    await renderCase({
      ...CLEAN_AUDIT,
      vehicle: { ...CLEAN_AUDIT.vehicle, motExpiryDate: "2026-12-22" },
      motHistory: [first!, { ...latest!, result: "UNKNOWN", expiryDate: "2027-12-19" }],
    });
    expect(screen.getByText("MOT status not known")).toBeInTheDocument();
    expect(screen.queryByText("MOT is valid")).toBeNull();
  });

  it("says so in both lists when DVLA knows about a newer MOT", async () => {
    const vehicle = { ...CLEAN_AUDIT.vehicle, motExpiryDate: "2028-03-13" };
    await renderCase({ ...CLEAN_AUDIT, vehicle });
    expect(screen.getAllByText(/DVLA knows about a newer MOT that we could not read/)).toHaveLength(
      2,
    );
  });

  it("offers to show an item on the car only when it has a place there", async () => {
    await renderCase(
      withFaults(
        [],
        [
          defect("Seat belt frayed", "MAJOR", "general"),
          defect("Brake worn", "ADVISORY", "front_brakes"),
        ],
      ),
    );
    expect(screen.queryByRole("link", { name: "See it on the car" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^2\. Brake worn/ }));
    expect(screen.getByRole("link", { name: "See it on the car" })).toHaveAttribute(
      "href",
      "#the-car",
    );
  });

  it.each([
    ["mock", 1],
    ["live-production", 0],
  ])("offers made-up cars only beside made-up records (%s)", async (vehicleSource, count) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        ...CLEAN_AUDIT,
        provenance: { ...CLEAN_AUDIT.provenance, vehicleSource },
      }),
    );
    const samples = vi
      .spyOn(api, "GET")
      .mockResolvedValue({ data: { plates: ["YP17 KRI", "MK15 CLI"] } } as never);
    render(<VehicleCaseFileClient registration="YP17KRI" />);
    await screen.findByRole("heading", { name: "Check another car" });
    await waitFor(() =>
      expect(screen.queryAllByRole("link", { name: "MK15 CLI" })).toHaveLength(count),
    );
    expect(screen.queryAllByText("Made-up cars you can try:")).toHaveLength(count);
    expect(samples).toHaveBeenCalledTimes(count);
  });

  it("renders honest 404 recovery UI when registration is not found", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: "We could not find that number plate. Check it and try again." }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );

    render(<VehicleCaseFileClient registration="ZZ99ZZZ" />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("We could not check ZZ99ZZZ");
    });
    expect(screen.getByRole("link", { name: "Return home" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("link", { name: /YP17 KRI/ })).not.toBeInTheDocument();
  });

  it("answers a question in plain words, with the letter, its sources and how it was made", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify(CLEAN_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope Advocate & Letter Drafter",
            toAgentId: "advocate-letter-drafter",
            intent: "letter-drafting-and-advocacy",
            reasonCode: "advocacy-intent-detected",
          },
          status: "Completed",
          summary:
            "A draft letter is ready for you to review.\nYou paid by credit card. The card provider can be jointly liable with the dealer.",
          effectiveTools: ["dvla_ves_lookup", "search_uk_knowledge", "verify_cra_eligibility"],
          toolReceipts: [
            {
              toolName: "dvla_ves_lookup",
              succeeded: true,
              summary: "DVLA (mock): 2017 FORD FIESTA.",
              executedAt: "2026-12-22T15:00:00Z",
            },
          ],
          citations: [
            {
              sectionRef: "CRA 2015 s.22",
              title: "Short-term right to reject",
              canonicalUrl: "https://www.legislation.gov.uk/ukpga/2015/15/section/22",
              licence: "OGL-3.0",
            },
          ],
          requiresHumanApproval: true,
          approvalNote: "Verify dates and dealer details before sending.",
          events: [
            {
              runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
              agentName: "Kerbscope Advocate & Letter Drafter",
              type: "handoff-published",
              occurredAt: "2026-12-22T15:00:00Z",
              data: {},
            },
            {
              runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
              agentName: "Kerbscope Advocate & Letter Drafter",
              type: "run-completed",
              occurredAt: "2026-12-22T15:00:01Z",
              data: {},
            },
          ],
          draftLetter: "DRAFT LETTER FOR HUMAN REVIEW\nTo: [Dealer Name]",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(<VehicleCaseFileClient registration="YP17 KRI" />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "2017 Ford Fiesta" })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText("Purchase date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("Fault reported date"), {
      target: { value: "2026-12-15" },
    });
    // Dates without a seller type are never sent as a dealer sale: the page says what is missing.
    fireEvent.click(screen.getByRole("button", { name: "Draft complaint letter" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Kerbscope still needs the seller type and how you paid.",
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // The same holds for a typed question that names no remedy or seller, and the text is kept.
    const question = screen.getByLabelText(/Your question about/);
    fireEvent.change(question, { target: { value: "What are my rights?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Kerbscope still needs the seller type and how you paid.",
    );
    expect(question).toHaveValue("What are my rights?");
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Dealer" } });
    expect(screen.queryByRole("alert")).toBeNull();

    // Nor is a payment method guessed: a finance or card buyer needs to know about the lender.
    fireEvent.click(screen.getByRole("button", { name: "Draft complaint letter" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Kerbscope still needs how you paid.");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText("Payment method"), { target: { value: "Cash" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Draft complaint letter" }));

    await waitFor(() => {
      expect(screen.getByTestId("car-answer")).toBeInTheDocument();
    });

    const assistantCallBody = JSON.parse(String(fetchSpy.mock.calls[1]?.[1]?.body)) as {
      craInput?: { purchaseDate: string; faultReportedDate: string; sellerType: string };
      dealerLetter?: boolean;
    };
    expect(assistantCallBody.dealerLetter).toBe(true);
    expect(assistantCallBody.craInput?.purchaseDate).toBe("2026-12-01");
    expect(assistantCallBody.craInput?.faultReportedDate).toBe("2026-12-15");
    expect(assistantCallBody.craInput?.sellerType).toBe("Dealer");
    expect(screen.getByRole("heading", { name: "Letter" })).toBeInTheDocument();
    expect(screen.getByText("Check this letter before you send it")).toBeInTheDocument();
    // The lender advice is only in the summary, so it must stay visible next to a letter.
    expect(
      screen.getByText(
        /^A draft letter is ready[^]*The card provider can be jointly liable with the dealer/,
      ),
    ).toBeInTheDocument();
    const how = screen.getByText("How Kerbscope worked this out").closest("details")!;
    expect(how).not.toHaveAttribute("open");
    expect(how).toHaveTextContent("DVLA vehicle record: done.");
    expect(document.body.textContent).not.toMatch(/verified|JEV|AG-UI|\bagents?\b|dvla_ves/i);
    expect(screen.getByRole("link", { name: /CRA 2015 s\.22/i })).toBeInTheDocument();

    // Regression test: running MOT & mileage audit after CRA dates are populated must NOT attach craInput.
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          runId: "87654321-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope MOT & History Analyst",
            toAgentId: "mot-history-analyst",
            intent: "vehicle-mot-and-history",
            reasonCode: "registration-audit-requested",
          },
          status: "Completed",
          summary: "DVLA (mock): 2017 FORD FIESTA.",
          effectiveTools: ["dvla_ves_lookup", "verify_mileage_and_ulez"],
          toolReceipts: [],
          citations: [],
          requiresHumanApproval: false,
          approvalNote: null,
          events: [],
          draftLetter: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Check the MOT and mileage" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(3);
    });
    const motCallBody = JSON.parse(String(fetchSpy.mock.calls[2]?.[1]?.body)) as {
      craInput?: unknown;
    };
    expect(motCallBody).toMatchObject({ topic: "History" });
    expect(motCallBody.craInput).toBeUndefined();

    // A letter request that gets a question instead of a letter shows the reply and nothing to copy.
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          runId: "77777777-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope Advocate & Letter Drafter",
            toAgentId: "advocate-letter-drafter",
            intent: "letter-drafting-and-advocacy",
            reasonCode: "advocacy-intent-detected",
          },
          status: "Completed",
          summary: "Kerbscope needs to know who sold the vehicle.",
          effectiveTools: [],
          toolReceipts: [],
          citations: [],
          requiresHumanApproval: false,
          approvalNote: null,
          events: [],
          draftLetter: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Draft complaint letter" }));
    await waitFor(() => {
      expect(screen.getByText("Kerbscope needs to know who sold the vehicle.")).toBeInTheDocument();
    });
    expect(screen.queryByText("Check this letter before you send it")).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy draft letter" })).toBeNull();

    // Regression test: custom consumer-rights prompts like "section 75" retain craInput.
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          runId: "99999999-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope UK Consumer Rights Specialist",
            toAgentId: "consumer-rights-specialist",
            intent: "uk-consumer-rights",
            reasonCode: "structured-cra-input-provided",
          },
          status: "Completed",
          summary: "ShortTermRightToReject verified.",
          effectiveTools: ["verify_cra_eligibility", "search_uk_knowledge"],
          toolReceipts: [],
          citations: [],
          requiresHumanApproval: false,
          approvalNote: null,
          events: [],
          draftLetter: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    fireEvent.change(screen.getByLabelText(/Your question about/), {
      target: { value: "Can I make a section 75 claim?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(5);
    });
    const s75CallBody = JSON.parse(String(fetchSpy.mock.calls[4]?.[1]?.body)) as {
      craInput?: { purchaseDate: string; faultReportedDate: string };
    };
    expect(s75CallBody.craInput?.purchaseDate).toBe("2026-12-01");
    expect(s75CallBody.craInput?.faultReportedDate).toBe("2026-12-15");

    // Someone who chose Private does not repeat it in the question: the choice must still be sent.
    fetchSpy.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Private" } });
    fireEvent.change(screen.getByLabelText(/Your question about/), {
      target: { value: "What are my rights?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(6);
    });
    const privateCallBody = JSON.parse(String(fetchSpy.mock.calls[5]?.[1]?.body)) as {
      craInput?: { sellerType: string };
    };
    expect(privateCallBody.craInput?.sellerType).toBe("Private");
  });

  it("sends completed purchase details with any typed question, and half-filled ones with none", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockImplementation(() => Promise.resolve(new Response("{}", { status: 500 })));
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify(CLEAN_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "2017 Ford Fiesta" })).toBeInTheDocument();
    });
    const ask = async (question: string) => {
      const call = fetchSpy.mock.calls.length;
      fireEvent.change(screen.getByLabelText(/Your question about/), {
        target: { value: question },
      });
      const run = await screen.findByRole("button", { name: "Ask" });
      fireEvent.click(run);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(call + 1));
      return JSON.parse(String(fetchSpy.mock.calls[call]?.[1]?.body)) as {
        craInput?: object;
        dealerLetter?: boolean;
      };
    };
    const question =
      "The car failed its MOT a week after I bought it. Does the dealer have to fix it?";

    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Dealer" } });
    expect((await ask(question)).craInput).toBeUndefined();

    await screen.findByRole("button", { name: "Ask" });
    fireEvent.change(screen.getByLabelText("Purchase date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Fault reported date"), {
      target: { value: "2026-12-15" },
    });
    fireEvent.change(screen.getByLabelText("Payment method"), { target: { value: "Cash" } });
    expect((await ask(question)).craInput).toMatchObject({ sellerType: "Dealer" });

    // Only the button asks for the legal letter: typed words do not reliably say who it is for.
    await screen.findByRole("button", { name: "Ask" });
    const typedLetter = await ask("Draft a rejection letter to the dealer");
    expect(typedLetter.craInput).toMatchObject({ sellerType: "Dealer" });
    expect(typedLetter.dealerLetter).toBeUndefined();
  });

  it("asks a credit card buyer for the price and sends only a real one", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify(CLEAN_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "2017 Ford Fiesta" })).toBeInTheDocument();
    });

    const payment = screen.getByLabelText("Payment method");
    expect(payment).toHaveAccessibleDescription(/PCP or HP, choose that/);
    expect([...payment.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
      "Choose how you paid",
      "Cash, debit card or bank transfer",
      "Credit card (even a deposit)",
      "PCP finance",
      "Hire purchase (HP)",
    ]);
    expect(screen.queryByLabelText(/Full price/)).toBeNull();

    fireEvent.change(screen.getByLabelText("Purchase date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Fault reported date"), {
      target: { value: "2026-12-15" },
    });
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Dealer" } });
    fireEvent.change(payment, { target: { value: "CreditCard" } });
    const draft = screen.getByRole("button", { name: "Draft complaint letter" });

    expect(
      screen.getByRole("link", { name: "Consumer Credit Act 1974, section 75(3)(b)" }),
    ).toHaveAttribute("href", "https://www.legislation.gov.uk/ukpga/1974/39/section/75");

    for (const wrong of ["0", "-5", "cheap", "8,50", "1e4", "£"]) {
      fireEvent.change(screen.getByLabelText(/Full price/), { target: { value: wrong } });
      fireEvent.click(draft);
      expect(screen.getByRole("alert"), wrong).toHaveTextContent(
        "Enter the car's full price in pounds",
      );
    }
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const price = screen.getByLabelText("Full price of the car in £ (optional)");
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(price).toHaveAccessibleDescription(/not just the amount on the card.*Enter the car's/);

    // The price changes nothing for a private sale, so a bad one neither shows nor blocks.
    fetchSpy.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Private" } });
    expect(screen.queryByLabelText(/Full price/)).toBeNull();
    fireEvent.click(draft);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2));
    expect(String(fetchSpy.mock.calls[1]?.[1]?.body)).not.toContain("cashPriceGbp");
    await waitFor(() => expect(draft).toBeEnabled());
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Dealer" } });

    const sends = async (typed: string, method: string, expected: number | undefined) => {
      const call = fetchSpy.mock.calls.length;
      fetchSpy.mockResolvedValueOnce(new Response("{}", { status: 500 }));
      fireEvent.change(payment, { target: { value: "CreditCard" } });
      fireEvent.change(screen.getByLabelText(/Full price/), { target: { value: typed } });
      fireEvent.change(payment, { target: { value: method } });
      await waitFor(() => expect(draft).toBeEnabled());
      fireEvent.click(draft);
      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(call + 1));
      const sent = JSON.parse(String(fetchSpy.mock.calls[call]?.[1]?.body)) as {
        craInput: { paymentMethod: string; cashPriceGbp?: number };
      };
      expect(sent.craInput.paymentMethod).toBe(method);
      expect(sent.craInput.cashPriceGbp).toBe(expected);
    };
    await sends("£8,500", "CreditCard", 8500);
    await sends("30000.01", "CreditCard", 30000.01);
    await sends("", "CreditCard", undefined);
    // A price typed before switching away from a card is not sent.
    await sends("8500", "PcpFinance", undefined);
  });

  it("says that an AI ordered the answer, with no streaming claims", async () => {
    let finish: (() => void) | undefined;
    const encoder = new TextEncoder();
    const event = (type: string, data: object) => ({
      runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
      agentName: "Kerbscope MOT & History Analyst",
      type,
      occurredAt: "2026-12-24T10:00:00Z",
      data,
    });
    const delta = event("text-delta", { delta: "Checked sentence." });
    const body = new ReadableStream({
      start(controller) {
        finish = () => {
          const result = {
            runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
            handoff: {
              fromAgent: "Kerbscope Orchestrator",
              toAgent: "Kerbscope MOT & History Analyst",
              toAgentId: "mot-history-analyst",
              intent: "vehicle-mot-and-history",
              reasonCode: "registration-audit-requested",
            },
            status: "Completed",
            summary: "Checked sentence.\nSecond sentence.",
            effectiveTools: [],
            toolReceipts: [],
            citations: [],
            requiresHumanApproval: false,
            approvalNote: null,
            events: [delta],
            draftLetter: null,
            synthesisMode: "llm-anthropic",
            modelId: "claude-haiku-4-5-20251001",
          };
          controller.enqueue(
            encoder.encode(
              `event: text-delta\ndata: ${JSON.stringify(delta)}\n\nevent: final-result\ndata: ${JSON.stringify(result)}\n\n`,
            ),
          );
          controller.close();
        };
      },
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify(CLEAN_AUDIT), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    fetchSpy.mockResolvedValueOnce(
      new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    );

    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    fireEvent.click(await screen.findByRole("button", { name: "Check the MOT and mileage" }));

    expect(await screen.findByTestId("agent-stream-preview")).toHaveTextContent(
      "Checking the records...",
    );
    finish?.();

    const answer = await screen.findByTestId("car-answer");
    expect(answer).toHaveTextContent("An AI (claude-haiku-4-5-20251001) chose what to show.");
    expect(screen.getByText(/^Checked sentence\.\s+Second sentence\./)).toHaveClass(
      "whitespace-pre-line",
    );
    expect(answer).not.toHaveTextContent(/token|streaming|Model:/);
  });

  const TOPIC_NEEDED = {
    runId: "topic-1",
    handoff: {
      fromAgent: "Kerbscope Orchestrator",
      toAgent: "Kerbscope Orchestrator",
      toAgentId: "",
      intent: "choose-topic",
      reasonCode: "no-specialist-chosen",
    },
    status: "TopicNeeded",
    summary: 'What do you need help with? Send the question again with "topic" set.',
    effectiveTools: [],
    toolReceipts: [],
    citations: [],
    requiresHumanApproval: false,
    approvalNote: null,
    events: [],
    draftLetter: null,
  };
  const reply = (body: object) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });

  it("asks what the person needs when no AI can choose, and keeps the question", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(reply(CLEAN_AUDIT));
    fetchSpy.mockResolvedValueOnce(reply(TOPIC_NEEDED));
    fetchSpy.mockResolvedValueOnce(
      reply({
        ...TOPIC_NEEDED,
        runId: "answer-1",
        handoff: {
          ...TOPIC_NEEDED.handoff,
          toAgentId: "consumer-rights-specialist",
          reasonCode: "topic-chosen",
        },
        status: "Completed",
        summary: "Checked sentence.",
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    fireEvent.change(await screen.findByLabelText(/Your question about/), {
      target: { value: "Is this fair?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    const choices = await screen.findByRole("group", { name: "What do you need help with?" });
    expect(choices).toHaveFocus();
    expect(choices).toHaveAccessibleDescription(/Is this fair\?/);
    // The text for people who call the API directly is not for this page.
    expect(document.body.textContent).not.toContain("Send the question again");
    expect(
      within(choices)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Car history and MOT", "A garage quote", "My rights", "Write a letter"]);

    // Half-filled purchase details must be finished first, and the choice stays on the page.
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "Dealer" } });
    fireEvent.click(within(choices).getByRole("button", { name: "My rights" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Kerbscope still needs");
    expect(choices).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Seller type"), { target: { value: "" } });

    fireEvent.click(within(choices).getByRole("button", { name: "My rights" }));
    expect(screen.getByRole("region", { name: "Ask about this car" })).toHaveFocus();
    expect(await screen.findByText("Checked sentence.")).toBeInTheDocument();
    expect(screen.queryByTestId("topic-choices")).toBeNull();
    expect(JSON.parse(String(fetchSpy.mock.calls[2]?.[1]?.body))).toEqual({
      message: "Is this fair?",
      registrationNumber: "YP17KRI",
      topic: "Rights",
    });
  });

  it("keeps the question while the person adds the purchase details it needs", async () => {
    const details = {
      ...TOPIC_NEEDED,
      runId: "details-1",
      handoff: {
        ...TOPIC_NEEDED.handoff,
        toAgentId: "consumer-rights-specialist",
        reasonCode: "topic-chosen",
      },
      status: "EvidenceUnavailable",
      verificationReasonCode: "missing-cra-input",
      summary: "To check your rights, Kerbscope needs the purchase date.",
    };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    for (const body of [CLEAN_AUDIT, TOPIC_NEEDED, details]) {
      fetchSpy.mockResolvedValueOnce(reply(body));
    }
    fetchSpy.mockResolvedValueOnce(
      reply({
        ...details,
        runId: "3",
        status: "Completed",
        verificationReasonCode: null,
        summary: "Your window.",
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    fireEvent.change(await screen.findByLabelText(/Your question about/), {
      target: { value: "Can I give it back?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    fireEvent.click(await screen.findByRole("button", { name: "My rights" }));

    const again = await screen.findByRole("button", { name: "Ask again with my purchase details" });
    expect(screen.getByTestId("car-answer")).toHaveTextContent("You asked: “Can I give it back?”");
    expect(screen.getByLabelText("Purchase date").closest("details")).toHaveAttribute("open");
    fireEvent.click(again);
    expect(screen.getByRole("alert")).toHaveTextContent("Kerbscope still needs the seller type");
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    for (const [label, value] of [
      ["Purchase date", "2026-12-01"],
      ["Fault reported date", "2026-12-15"],
      ["Seller type", "Dealer"],
      ["Payment method", "Cash"],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.click(again);
    await waitFor(() => expect(screen.getByText("Answer: Your window.")).toHaveRole("status"));
    expect(JSON.parse(String(fetchSpy.mock.calls[3]?.[1]?.body))).toMatchObject({
      message: "Can I give it back?",
      topic: "Rights",
      craInput: { sellerType: "Dealer", paymentMethod: "Cash" },
    });
  });

  it("does not take the keyboard from someone who is filling in the purchase details", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(reply(CLEAN_AUDIT));
    fetchSpy.mockResolvedValueOnce(reply(TOPIC_NEEDED));
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    fireEvent.change(await screen.findByLabelText(/Your question about/), {
      target: { value: "Is this fair?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    const seller = screen.getByLabelText("Seller type");
    seller.closest("details")!.open = true;
    seller.focus();

    expect(await screen.findByTestId("topic-choices")).toBeInTheDocument();
    expect(seller).toHaveFocus();
  });

  it("does not take the keyboard from someone who is typing the next question", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(reply(CLEAN_AUDIT));
    let answer = () => {};
    fetchSpy.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = () => resolve(reply(TOPIC_NEEDED));
      }),
    );
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    const box = await screen.findByLabelText(/Your question about/);
    fireEvent.change(box, { target: { value: "Is this fair?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    box.focus();
    fireEvent.change(box, { target: { value: "And the tax" } });
    answer();

    expect(await screen.findByTestId("topic-choices")).toBeInTheDocument();
    expect(box).toHaveFocus();
  });

  it("puts a typed question back in the box when the answer fails", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fetchSpy.mockResolvedValueOnce(reply(CLEAN_AUDIT));
    fetchSpy.mockRejectedValueOnce(new TypeError("offline"));
    render(<VehicleCaseFileClient registration="YP17 KRI" />);
    const box = await screen.findByLabelText(/Your question about/);
    fireEvent.change(box, { target: { value: "Is this fair?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not answer just now.");
    expect(box).toHaveValue("Is this fair?");
  });
});
