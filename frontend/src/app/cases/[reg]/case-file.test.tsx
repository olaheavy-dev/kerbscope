import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/browser";
import { takeChatRequest } from "@/lib/chat/handoff";
import { VehicleCaseFileClient } from "@/components/VehicleCaseFileClient";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

const pushMock = vi.fn();

vi.mock("@/assets/recovery-car.webp", () => ({
  default: { src: "/recovery-car.webp", width: 1280, height: 720 },
}));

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

  it.each([
    ["Copy summary", "Summary copied"],
    ["Copy the questions", "Questions copied"],
  ])(
    "puts %s back after a moment, and leaves no timer when the page closes",
    async (name, done) => {
      await renderCase(CLEAN_AUDIT);
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      const started = vi.spyOn(window, "setTimeout");
      const stopped = vi.spyOn(window, "clearTimeout");
      fireEvent.click(screen.getByRole("button", { name }));
      await screen.findByRole("button", { name: done });
      const isOurs = (call: unknown[]) => [2000, 4000].includes(call[1] as number);
      await waitFor(() => expect(started.mock.calls.some(isOurs)).toBe(true));
      const goBack = started.mock.calls.find(isOurs)?.[0] as () => void;
      act(() => goBack());
      expect(screen.getByRole("button", { name })).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name }));
      await screen.findByRole("button", { name: done });
      const timers = () =>
        started.mock.results.filter((_, i) => isOurs(started.mock.calls[i] ?? []));
      // React starts the timer a moment after it shows the words.
      await waitFor(() => expect(timers()).toHaveLength(2));
      const last = timers()[1]?.value;
      cleanup();
      expect(stopped).toHaveBeenCalledWith(last);
    },
  );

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
    expect(screen.getByRole("region", { name: "Mileage over time" })).toHaveTextContent(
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
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent("The mileage went down.");
    expect(mileage).toHaveTextContent("23,500 fewer than the reading before");
    expect(mileage.querySelectorAll("line[stroke*='danger']")).toHaveLength(1);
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
    expect(screen.getByLabelText("Another number plate")).toHaveAttribute(
      "placeholder",
      "Enter reg",
    );
    expect(screen.queryByText("Made-up cars you can try:")).toBeNull();
    for (const name of ["MOT history", "Mileage over time", "Car details"]) {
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
    expect(screen.getByRole("link", { name: "Check another car" })).toHaveAttribute("href", "/");
    // The same wrong plate would give the same answer.
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /YP17 KRI/ })).not.toBeInTheDocument();
  });

  it("gets the records again when they could not be read, and keeps the focus", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ title: "Bad Gateway" }, { status: 502 }))
      .mockResolvedValueOnce(Response.json(CLEAN_AUDIT));
    render(<VehicleCaseFileClient registration="YP17KRI" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByRole("region", { name: "Loading car check" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(/^Getting the DVLA and MOT records/);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/Ford Fiesta/i);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends a question to the chat with this car, and nothing in the address", async () => {
    await renderCase(CLEAN_AUDIT);
    const ask = screen.getByRole("region", { name: "Ask about this car" });
    fireEvent.click(within(ask).getByRole("button", { name: "Ask" }));
    expect(pushMock).not.toHaveBeenCalled();
    expect(within(ask).getByRole("alert")).toHaveTextContent("Type your question first.");
    expect(within(ask).getByLabelText("Your question about this car")).toHaveFocus();

    fireEvent.change(within(ask).getByLabelText("Your question about this car"), {
      target: { value: " Is the brake disc serious? " },
    });
    fireEvent.click(within(ask).getByRole("button", { name: "Ask" }));
    expect(pushMock.mock.calls).toEqual([["/"]]);
    expect(takeChatRequest()).toEqual({
      audit: CLEAN_AUDIT,
      question: "Is the brake disc serious?",
    });
    expect(takeChatRequest()).toBeNull();
  });

  it.each([
    ["Check a garage quote", "Quote"],
    ["I bought it and it has a fault", "Rights"],
    ["Write a letter", "Letter"],
  ])("opens the chat for: %s", async (name, topic) => {
    await renderCase(CLEAN_AUDIT);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(pushMock.mock.calls).toEqual([["/"]]);
    expect(takeChatRequest()).toEqual({ audit: CLEAN_AUDIT, topic });
  });

  it("puts the next MOT beside a car with no faults, and under one with faults", async () => {
    const isBesideTheCar = (text: string) =>
      screen
        .getByRole("region", { name: /\d things? on the last MOT$|^The last MOT/ })
        .parentElement!.contains(screen.getByRole("heading", { name: text }));
    await renderCase(CLEAN_AUDIT);
    expect(isBesideTheCar("Before you pay, ask the seller")).toBe(true);
    expect(isBesideTheCar("Before the next MOT")).toBe(false);
    cleanup();
    await renderCase({ ...CLEAN_AUDIT, motHistory: CLEAN_AUDIT.motHistory.slice(0, 1) });
    expect(isBesideTheCar("Before the next MOT")).toBe(true);
  });

  it("names the chosen part on the car", async () => {
    await renderCase(CLEAN_AUDIT);
    // The tests give the photo no size, so this uses a drawing.
    fireEvent.click(screen.getByRole("button", { name: "Front wheels" }));
    expect(screen.getByTestId("chosen-part")).toHaveTextContent("Front brake");
    fireEvent.click(screen.getByRole("button", { name: /^1\. Nearside front brake disc/ }));
    expect(screen.queryByTestId("chosen-part")).toBeNull();
  });

  it("shows the mileage without opening anything, and each reading behind it", async () => {
    await renderCase(CLEAN_AUDIT);
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent("No mileage drop found. About 9,150 miles a year.");
    expect(
      within(mileage).getByRole("img", {
        name: "Mileage from 42,100 to 51,250 miles across 2 readings",
      }),
    ).toBeInTheDocument();
    expect(within(mileage).getAllByRole("listitem", { hidden: true })[1]).toHaveTextContent(
      "14 March 202651,250 miles9,150 more than the reading before",
    );
  });

  it.each([
    [0, "No mileage readings recorded yet."],
    [1, "We need at least 2 readings to compare mileage."],
  ])("says why there is no line with %i readings", async (count, sentence) => {
    const motHistory = CLEAN_AUDIT.motHistory.slice(0, count);
    await renderCase({ ...CLEAN_AUDIT, motHistory, motHistoryRead: true });
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent(sentence);
    expect(within(mileage).queryByRole("img")).toBeNull();
  });

  it.each([
    [
      "The mileage readings are too close together to show a pattern.",
      [{ ...CLEAN_AUDIT.motHistory[1]!, completedDate: "2026-03-12" }, CLEAN_AUDIT.motHistory[1]!],
    ],
    [
      "The newest MOT has no mileage reading.",
      [
        ...CLEAN_AUDIT.motHistory,
        {
          ...CLEAN_AUDIT.motHistory[1]!,
          completedDate: "2026-12-01",
          odometerAvailable: false,
        },
      ],
    ],
  ])("says why the readings cannot be compared: %s", async (sentence, motHistory) => {
    await renderCase({ ...CLEAN_AUDIT, motHistory, motHistoryRead: true });
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent(sentence);
    expect(mileage).not.toHaveTextContent(/No mileage drop found|at least 2 readings/);
  });
});
