import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CarDetails } from "@/components/chat/CarDetails";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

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
    ulezReason: "Euro 6 petrol cars meet London's ULEZ standard, which needs Euro 4 or newer.",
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
    ulezReason: "Euro 5 diesel cars do not meet London's ULEZ standard, which needs Euro 6.",
    clockingDetected: true,
    clockingFlags: ["The mileage went down from 98,500 on 2024-05-01 to 75,000 on 2025-05-01."],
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
});

/** Opens "View details" on a car, as a person does from the chat. */
function openDetails(audit: VehicleAuditResponse) {
  render(<CarDetails audit={audit} />);
  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  return within(screen.getByRole("dialog"));
}

const lastMot = () => screen.getByRole("region", { name: /^On the last MOT/ });

describe("the car details window", () => {
  it("names no internal things, and copies a summary", async () => {
    openDetails(CLEAN_AUDIT);
    const notChecked = screen.getByRole("region", { name: "What we did not check" });
    expect(notChecked).toHaveTextContent(/Outstanding finance.*Stolen or written off/);
    expect(screen.getByText(/Sample data, not a real car/)).toBeInTheDocument();
    // Words for people who build the site, not for people who buy cars.
    expect(document.body.textContent).not.toMatch(/JEV odometer|ledger|3\/4|Durable|archetype/i);

    expect(
      within(screen.getByRole("dialog")).getByText("Open Government Licence v3.0"),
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
      "Worth viewing, but ask about 1 item from the last MOT\n- The latest MOT",
    );
    expect(copied).toContain("We did not check for money owed on the car, theft or write-offs.");
    expect(copied).toContain("Mileage check: No mileage drop found");
    expect(screen.getByRole("button", { name: "Summary copied" })).toBeInTheDocument();
  });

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
      openDetails(CLEAN_AUDIT);
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
      const started = vi.spyOn(window, "setTimeout");
      const stopped = vi.spyOn(window, "clearTimeout");
      fireEvent.click(screen.getByRole("button", { name }));
      await screen.findByRole("button", { name: done });
      const isOurs = (call: unknown[]) => call[1] === 4000;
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
      openDetails({
        ...CLEAN_AUDIT,
        vehicle: { ...CLEAN_AUDIT.vehicle, euroStatus: "Unknown" },
        verification: {
          ...CLEAN_AUDIT.verification,
          ulezStatus,
          ulezCompliant: false,
          ulezReason: "Euro emissions status is not recorded by DVLA.",
        },
      });

      expect(screen.getByText("ULEZ not known").closest("li")).toHaveAttribute(
        "data-tone",
        "neutral",
      );
      expect(await copiedCaseSummary()).toContain("ULEZ: Not known (check with TfL)");
    },
  );

  it("says mileage could not be checked when no MOT history was read", async () => {
    openDetails({ ...CLEAN_AUDIT, motHistory: [], motHistoryRead: false });

    expect(screen.getByRole("region", { name: "Mileage over time" })).toHaveTextContent(
      "Mileage could not be checked because no MOT history was available.",
    );
    expect(screen.getByRole("region", { name: "MOT history" })).toHaveTextContent(
      "MOT history could not be checked.",
    );
    expect(screen.queryByText(/No faults are recorded|There are no MOT tests/)).toBeNull();

    const copied = await copiedCaseSummary();
    expect(copied).toContain("Mileage check: Mileage could not be checked");
    expect(copied).toContain("MOT tests on file: Not checked");
  });

  it("shows where the mileage went down", () => {
    openDetails(CLOCKED_AUDIT);

    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent("The mileage went down.");
    expect(mileage.querySelectorAll("line[stroke*='danger']")).toHaveLength(1);
  });

  it("shows a pass as a pass and a fail as a fail, and keeps a chosen pin red", () => {
    openDetails(CLOCKED_AUDIT);

    expect(screen.getByText("Failed")).toHaveClass("text-status-danger");
    expect(screen.getByText("Passed")).toHaveClass("text-status-success");
    const pin = screen.getByRole("button", { name: /Inspect MOT defect 1, major/ });
    fireEvent.click(pin);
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

  it("shows every item in full, and a pin and its item choose each other", () => {
    const tyre = defect("Offside rear tyre worn", "DANGEROUS", "rear_right_tyre");
    openDetails(
      withFaults(
        [tyre, defect("An older fault", "MAJOR", "engine_bay")],
        [defect("Nearside front brake disc worn", "ADVISORY", "front_left_brake"), tyre],
      ),
    );

    const list = within(screen.getByRole("list", { name: "MOT items in full" }));
    const [first, second] = list.getAllByRole("listitem");
    // The window lists the worst item first.
    expect(first).toHaveTextContent("It must be repaired before anyone drives it.");
    expect(first).toHaveTextContent("Also recorded on 14 March 2025.");
    // The questions for the seller ask about it.
    expect(first).not.toHaveTextContent("Has this been put right");
    expect(first).toHaveTextContent("Rear right, as you sit in the car facing forwards.");
    expect(list.queryByText(/An older fault/)).toBeNull();
    expect(lastMot()).not.toHaveTextContent(/not repaired/);

    fireEvent.click(screen.getByRole("button", { name: /Inspect MOT defect 2, advisory/ }));
    expect(second).toHaveClass("border-accent-primary");
    expect(second).toHaveFocus();

    fireEvent.click(list.getByRole("button", { name: /^See it on the car: .*tyre/i }));
    expect(screen.getByRole("button", { name: /Inspect MOT defect 1, dangerous/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Inspect MOT defect 2, advisory/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(first).toHaveClass("border-accent-primary");
    expect(second).not.toHaveClass("border-accent-primary");
  });

  it("gives each fault in the tester's words once, and its short name everywhere else", () => {
    const words = [
      "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened",
      "Nearside front suspension arm pin or bush worn but not resulting in excessive movement",
      "Offside rear tyre tread depth below requirements of 1.6mm",
    ];
    const items = [
      defect(words[0]!, "ADVISORY", "front_left_brake"),
      defect(words[1]!, "ADVISORY", "front_left_suspension"),
      defect(words[2]!, "MAJOR", "rear_right_tyre"),
    ];
    openDetails(withFaults([items[1]!], items));
    // The MOT history is the closed copy of the whole record.
    const dialog = screen.getByRole("dialog").cloneNode(true) as HTMLElement;
    dialog.querySelectorAll('[aria-label="MOT history"], #records-mot').forEach((e) => e.remove());
    const history = [...dialog.querySelectorAll("details")].filter((box) =>
      /MOT history/.test(box.querySelector("summary")!.textContent!),
    );
    history.forEach((box) => box.remove());
    for (const text of words) expect(dialog.textContent!.split(text), text).toHaveLength(2);

    const questions = screen.getByRole("region", { name: "Questions for the seller" });
    expect(questions).toHaveTextContent(
      "recorded: front brake discs worn or scored; front left suspension pin or bush worn.",
    );
    const price = screen.getByRole("region", { name: "Negotiating the price" });
    expect(price).toHaveTextContent("Rear right tyre worn below the legal limit");
    expect(price.querySelectorAll("li svg")).toHaveLength(3);
    // The grade is a word too, not only a colour.
    expect([...price.querySelectorAll("li")].map((li) => li.textContent)).toEqual([
      expect.stringMatching(/Major$/),
      expect.stringMatching(/Advisory$/),
      expect.stringMatching(/Advisory$/),
    ]);
    expect(price).toHaveTextContent("that these were put right, it is fair to bring them up.");
  });

  it("says once what an advisory means, and a warning on each serious fault", () => {
    openDetails(
      withFaults(
        [],
        [
          defect("Nearside front tyre worn close to legal limit", "ADVISORY", "front_left_tyre"),
          defect("Offside front tyre worn close to legal limit", "ADVISORY", "front_right_tyre"),
          defect("Brake hose damaged", "DANGEROUS", "front_left_brake"),
          defect("Tyre has ply or cords exposed", "MAJOR", "rear_left_tyre"),
        ],
      ),
    );
    const text = lastMot().textContent!;
    expect(text.split("does not make a car fail its MOT")).toHaveLength(2);
    expect(text).toContain("It must be repaired before anyone drives it.");
    expect(text).toContain("You might not be allowed to drive it until it is fixed.");
  });

  it.each([
    [
      ["MINOR"],
      "A minor fault does not make a car fail its MOT. It is something to watch, or to fix in the future.",
    ],
    [
      ["MINOR", "ADVISORY"],
      "Minor faults and advisories do not make a car fail its MOT. They are something to watch, or to fix in the future.",
    ],
    [["MAJOR"], null],
  ])("explains only the grades that are on the list: %s", (grades, sentence) => {
    openDetails(
      withFaults(
        [],
        grades.map((grade) => defect(`Item ${grade}`, grade, "engine_bay")),
      ),
    );
    if (sentence) expect(lastMot()).toHaveTextContent(sentence);
    else expect(lastMot()).not.toHaveTextContent(/something to watch/);
  });

  it("lists every fault, and says when only some are marked on the car", () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      defect(`Fault number ${index + 1}`, "ADVISORY", "engine_bay"),
    );
    openDetails(withFaults([], many));
    const list = screen.getByRole("list", { name: "MOT items in full" });
    expect(list.children).toHaveLength(8);
    expect(screen.getAllByRole("button", { name: /Inspect MOT defect/ })).toHaveLength(6);
    expect(lastMot()).toHaveTextContent("Only the first 6 have a number on or beside the car.");
    expect(within(list).getAllByRole("button", { name: /^See it on the car/ })).toHaveLength(6);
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
  ])("says why there are no items: %s", async (_case, audit, message) => {
    openDetails(audit);
    expect(lastMot()).toHaveTextContent(message);
    expect(screen.queryByRole("button", { name: /Inspect MOT defect/ })).toBeNull();
  });

  it("never says a car had no faults when the record is a fail, is unclear, or has another test that day", async () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    const show = async (...motHistory: VehicleAuditResponse["motHistory"]) => {
      openDetails({ ...CLEAN_AUDIT, motHistory });
      const text = lastMot().querySelector("p")!.textContent;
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
    openDetails({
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
    const list = lastMot();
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
    openDetails({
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
    const list = lastMot();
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
    openDetails({
      ...CLEAN_AUDIT,
      motHistory: [
        failed("2026-03-02", "Front brake disc worn"),
        failed("2026-03-12", "Front brake pads worn"),
        { ...latest!, defects: [] },
      ],
    });
    const list = lastMot();
    expect(list).toHaveTextContent("On the failed tests on 2 March 2026 and 12 March 2026");
    expect(list).toHaveTextContent("Front brake pads wornMajorOn the MOT of 12 March 2026");
    expect(list).toHaveTextContent("Front brake disc wornMajorOn the MOT of 2 March 2026");
  });

  it("links an estimated ULEZ status to TfL's checker, and shows no warning colour", async () => {
    const ulezReason = "Probably meets the ULEZ standard, based on its age. Check with TfL.";
    openDetails({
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
    openDetails({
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
    for (const name of ["MOT history", "Car details"]) {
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
    openDetails(CLEAN_AUDIT);
    const writeText = vi.fn().mockRejectedValue(new Error("refused"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole("button", { name: "Copy the questions" }));
    expect(await screen.findByText("Could not copy. Select the text instead.")).toBeInTheDocument();
  });

  it("says which item was fixed during the test", () => {
    openDetails(
      withFaults(
        [],
        [
          defect("Headlamp aim low", "PRS", "front_lights"),
          defect("Brake worn", "ADVISORY", "front_brakes"),
        ],
      ),
    );
    const items = screen.getByRole("list", { name: "MOT items in full" }).children;
    expect(items).toHaveLength(2);
    expect(
      [...items].filter((item) => /fixed during the test/i.test(item.textContent!)),
    ).toHaveLength(1);
  });

  it("says when DVLA knows about a newer MOT", async () => {
    const audit = withFaults([], [defect("Brake worn", "ADVISORY", "front_brakes")]);
    openDetails({ ...audit, vehicle: { ...audit.vehicle, motExpiryDate: "2028-03-13" } });
    expect(
      screen.getByRole("heading", { name: "On the last MOT we could read" }),
    ).toBeInTheDocument();
  });

  it("gives points for the price talk, by name and with no amount", async () => {
    openDetails(CLEAN_AUDIT);
    const points = screen.getByRole("region", { name: "Negotiating the price" });
    expect(within(points).getByRole("listitem")).toHaveTextContent(
      "Nearside front brake disc worn, pitted or scored",
    );
    expect(points).toHaveTextContent("that this was put right, it is fair to bring it up.");
    expect(points).not.toHaveTextContent("£");
    expect(points).toHaveTextContent("We do not suggest an amount");
  });

  it("shows no price points for a car with nothing recorded", async () => {
    openDetails(withFaults([], []));
    expect(screen.queryByText("Negotiating the price")).toBeNull();
    expect(
      screen.getByText(/The latest MOT we could read has no minor faults/),
    ).toBeInTheDocument();
  });

  it("says when the next MOT is due, what to look at first, and what the list is not", async () => {
    openDetails(CLEAN_AUDIT);
    const box = screen.getByRole("heading", { name: "Before the next MOT" }).closest("details")!;
    expect(box).not.toHaveAttribute("open");
    expect(box).toHaveTextContent("The next MOT is due by 13 March 2027. 1 item to have checked.");
    expect(within(box).getByRole("listitem")).toHaveTextContent("Nearside front brake disc worn");
    expect(box).toHaveTextContent("It is not a full inspection");
  });

  it("puts a serious fault first in the price talk, and never leaves it out of the MOT box", async () => {
    openDetails(withFaults([], [defect("Brake pipe leaking", "DANGEROUS", "front_brakes")]));
    const points = screen.getByRole("region", { name: "Negotiating the price" });
    expect(points).toHaveTextContent("fixed before you buy, whatever the price");
    const box = screen.getByRole("heading", { name: "Before the next MOT" }).closest("details")!;
    expect(box).toHaveTextContent("That MOT also recorded 1 other fault");
  });

  it("does not call an MOT valid when DVLA's date has passed and the last result is unknown", async () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    openDetails({
      ...CLEAN_AUDIT,
      vehicle: { ...CLEAN_AUDIT.vehicle, motExpiryDate: "2026-12-22" },
      motHistory: [first!, { ...latest!, result: "UNKNOWN", expiryDate: "2027-12-19" }],
    });
    expect(screen.getByText("MOT status not known")).toBeInTheDocument();
    expect(screen.queryByText("MOT is valid")).toBeNull();
  });

  it("says so in both lists when DVLA knows about a newer MOT", async () => {
    const vehicle = { ...CLEAN_AUDIT.vehicle, motExpiryDate: "2028-03-13" };
    openDetails({ ...CLEAN_AUDIT, vehicle });
    expect(screen.getAllByText(/DVLA knows about a newer MOT that we could not read/)).toHaveLength(
      2,
    );
  });

  it("offers to show an item on the car only when it has a place there", () => {
    openDetails(
      withFaults(
        [],
        [
          defect("Seat belt frayed", "MAJOR", "general"),
          defect("Brake worn", "ADVISORY", "front_brakes"),
        ],
      ),
    );
    const buttons = screen.getAllByRole("button", { name: /^See it on the car/ });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName(/brake/i);
  });

  it("moves from an item to the named car, and leaves the answer to the card", () => {
    openDetails(CLEAN_AUDIT);
    // The card that opened this window shows the answer.
    expect(screen.queryByTestId("verdict-icon")).toBeNull();
    const show = screen.getByRole("button", { name: /^See it on the car/ });
    // From this width the car is beside the list.
    expect(show).toHaveClass("min-[900px]:hidden");
    fireEvent.click(show);
    expect(screen.getByRole("region", { name: "The car" })).toHaveFocus();
  });

  it.each([
    ["refuses", vi.fn().mockRejectedValue(new Error("refused"))],
    ["has no clipboard", undefined],
  ])("says so when the browser %s to copy the summary", async (_case, writeText) => {
    openDetails(CLEAN_AUDIT);
    Object.defineProperty(navigator, "clipboard", {
      value: writeText ? { writeText } : undefined,
      configurable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy summary" }));
    expect(
      await screen.findByRole("button", { name: "Could not copy the summary. Try again." }),
    ).toBeInTheDocument();
  });

  it("shows the mileage without opening anything, and each reading behind it", async () => {
    openDetails(CLEAN_AUDIT);
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent("No mileage drop found. About 9,200 miles a year.");
    expect(
      within(mileage).getByRole("img", {
        name: "Mileage from 42,100 to 51,250 miles across 2 readings",
      }),
    ).toBeInTheDocument();
    expect(mileage).toHaveTextContent("42,100 miles14 March 202551,250 miles14 March 2026");
    // The line already shows both readings.
    expect(within(mileage).queryByText(/^See/)).toBeNull();
  });

  it("lists every reading when there are three", () => {
    const [first] = CLEAN_AUDIT.motHistory;
    const older = { ...first!, completedDate: "2024-03-14", odometerMiles: 50_000 };
    openDetails({ ...CLEAN_AUDIT, motHistory: [older, ...CLEAN_AUDIT.motHistory] });
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(within(mileage).getByText("See all 3 readings")).toBeInTheDocument();
    const items = within(mileage).getAllByRole("listitem", { hidden: true });
    expect(items[1]).toHaveTextContent("7,900 fewer than the reading before");
    expect(items[2]).toHaveTextContent(
      "14 March 202651,250 miles9,150 more than the reading before",
    );
  });

  it.each([
    ["Ford", "Fiesta", "hatchback", false],
    ["Ford", "Fiesta", "unknown", false],
    ["Rover", "75", "saloon", false],
    ["Rover", "Something", "unknown", true],
    ["Rover", "Something", "", true],
  ])("asks for the shape only when it guessed: %s %s, %s", (make, model, bodyArchetype, asks) => {
    openDetails({
      ...CLEAN_AUDIT,
      vehicle: { ...CLEAN_AUDIT.vehicle, make, model, bodyArchetype },
    });
    expect(screen.queryByText("Wrong body shape? Change it") !== null).toBe(asks);
    if (!asks) return;
    const suv = screen.getByRole("button", { name: "SUV" });
    fireEvent.click(suv);
    expect(suv).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("stage-visual-hero-cutout")).toHaveAttribute("data-archetype", "SUV");
  });

  it("has no rough drawings, only the car and the 3D car", () => {
    openDetails(CLOCKED_AUDIT);
    const car = within(screen.getByRole("region", { name: "The car" }));
    const names = car.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual(["1", "View in 3D"]);
    expect(car.queryByRole("img", { name: /Drawing/ })).toBeNull();
  });

  it("gives a fault from a failed test the look of its severity", () => {
    const [first, latest] = CLEAN_AUDIT.motHistory;
    const fail = {
      ...latest!,
      testNumber: "am",
      result: "FAILED",
      defects: [defect("Nearside front tyre worn", "DANGEROUS", "front_left_tyre")],
    };
    openDetails({ ...CLEAN_AUDIT, motHistory: [first!, fail, { ...latest!, defects: [] }] });
    const label = within(lastMot()).getByText("Dangerous");
    expect(label).toHaveClass("text-status-danger");
    expect(label.closest("li")!.querySelector("svg")).not.toBeNull();
  });

  it("names what DVLA left out in one line, with no empty rows", () => {
    openDetails({
      ...CLEAN_AUDIT,
      vehicle: {
        ...CLEAN_AUDIT.vehicle,
        dateOfLastV5CIssued: null,
        monthOfFirstRegistration: null,
        markedForExport: null,
      },
    });
    const details = screen.getByRole("region", { name: "Car details" });
    expect(details).not.toHaveTextContent("Not recorded");
    expect(details).toHaveTextContent(
      "Not on the DVLA record: last logbook date, first registration, export marker.",
    );
  });

  it("shows the MOT history in plain words, without our own names for the parts", () => {
    openDetails(CLEAN_AUDIT);
    const history = screen.getByRole("region", { name: "MOT history" });
    expect(history).toHaveTextContent("51,250 miles");
    expect(history).toHaveTextContent("No faults recorded.");
    expect(history).not.toHaveTextContent(/front left brake/i);
  });

  it("says when the first MOT is due, and does not ask for a valid one", () => {
    openDetails({
      ...CLEAN_AUDIT,
      vehicle: {
        ...CLEAN_AUDIT.vehicle,
        motStatus: "No details held by DVLA",
        motExpiryDate: null,
        monthOfFirstRegistration: "2025-06",
        typeApproval: "M1",
      },
      motHistory: [],
      motHistoryRead: true,
    });
    const check = screen.getByText("First MOT due").closest("li")!;
    expect(check).toHaveTextContent("In June 2028 in England, Scotland and Wales.");
    expect(check).toHaveAttribute("data-tone", "neutral");
    expect(screen.queryByText(/valid MOT/)).toBeNull();
  });

  it.each([
    [0, "No mileage readings recorded yet."],
    [1, "We need at least 2 readings to compare mileage."],
  ])("says why there is no line with %i readings", async (count, sentence) => {
    const motHistory = CLEAN_AUDIT.motHistory.slice(0, count);
    openDetails({ ...CLEAN_AUDIT, motHistory, motHistoryRead: true });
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
    openDetails({ ...CLEAN_AUDIT, motHistory, motHistoryRead: true });
    const mileage = screen.getByRole("region", { name: "Mileage over time" });
    expect(mileage).toHaveTextContent(sentence);
    expect(mileage).not.toHaveTextContent(/No mileage drop found|at least 2 readings/);
  });
});
