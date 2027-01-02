import { Activity, StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";
import { api } from "@/lib/api/browser";
import { sendToChat } from "@/lib/chat/handoff";
import { saveCard } from "@/lib/reportCard/save";
import { todayInUk } from "@/lib/vehicles/checks";
import Home from "./page";
import * as viewer from "@/components/car3d/Car3dView";
import type { SimilarCars, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { finishSteps } from "@/testing/finishSteps";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const push = vi.hoisted(() => vi.fn());
vi.mock("@/lib/reportCard/save", () => ({ saveCard: vi.fn() }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ push }),
}));

const SAMPLE_AUDIT: VehicleAuditResponse = {
  vehicle: {
    registrationNumber: "YP17KRI",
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
    taxDueDate: "2099-03-01",
    motExpiryDate: "2099-03-14",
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
      completedDate: "2098-03-14",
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
        { text: "Item 3 defect", severity: "ADVISORY", zone: "tyres" },
        { text: "Item 4 defect", severity: "ADVISORY", zone: "exhaust_emissions" },
        { text: "Item 5 defect", severity: "ADVISORY", zone: "chassis_underbody" },
        { text: "Item 6 defect", severity: "ADVISORY", zone: "general" },
        { text: "Item 7 dangerous defect", severity: "DANGEROUS", zone: "brakes" },
      ],
      expiryDate: "2099-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T11:30:00Z",
    },
  ],
  verification: {
    ulezCompliant: true,
    ulezReason:
      "Euro 6 petrol and petrol hybrid cars meet London's ULEZ standard, which needs Euro 4 or newer.",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "live-production",
    motSource: "live",
  },
};

function mockApiFetch(auditPayload: VehicleAuditResponse = SAMPLE_AUDIT) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

    if (url.endsWith("/api/v1/vehicles/audit")) {
      return new Response(JSON.stringify(auditPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (url.endsWith("/api/v1/assistant/stream")) {
      return new Response(
        JSON.stringify({
          runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
          handoff: {
            fromAgent: "Kerbscope Orchestrator",
            toAgent: "Kerbscope MOT & History Analyst",
            toAgentId: "mot-history-analyst",
            intent: "vehicle-mot-and-history",
            reasonCode: "registration-audit-requested",
          },
          status: "Completed",
          summary: "Brake discs significantly and obviously worn are a major defect.",
          effectiveTools: ["dvla_ves_lookup", "dvsa_mot_history", "search_uk_knowledge"],
          toolReceipts: [
            {
              toolName: "dvsa_mot_history",
              succeeded: true,
              summary: "DVSA (live): FORD FIESTA, 2 MOT tests.",
              executedAt: "2026-12-23T21:40:00Z",
            },
          ],
          citations: [
            {
              sectionRef: "s.1.1.14",
              title: "DVSA MOT Inspection Manual",
              canonicalUrl:
                "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles",
              licence: "OGL-3.0",
            },
          ],
          requiresHumanApproval: false,
          approvalNote: null,
          events: [],
          draftLetter: null,
          synthesisMode: "llm-anthropic",
          modelId: "claude-haiku-4-5-20251001",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response("Not found", { status: 404 });
  });
}

const RUN = {
  runId: "run-1",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope Orchestrator",
    toAgentId: "",
    intent: "",
    reasonCode: "ai-chosen",
  },
  status: "Completed",
  summary: "Checked sentence.",
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
};
const from = (toAgentId: string) => ({ ...RUN.handoff, toAgentId });

/** Answers each question to the assistant in turn. The last answer repeats. */
function mockAnswers(answers: (() => Response | Promise<Response>)[]) {
  const fetchMock = mockApiFetch();
  const respond = fetchMock.getMockImplementation()!;
  let runs = 0;
  fetchMock.mockImplementation(async (input, init) => {
    if (!String(input).endsWith("/assistant/stream")) return respond(input, init);
    return answers[Math.min(runs++, answers.length - 1)]!();
  });
  return fetchMock;
}

const sent = (fetchMock: ReturnType<typeof mockApiFetch>, path: string) =>
  fetchMock.mock.calls
    .filter(([url]) => String(url).endsWith(path))
    .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);

const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

function checkPlate(plate = "YP17 KRI") {
  say(plate);
}

/** Opens the large window of a quote or a rights card, and gives what is in it. */
function openWindow(name: string) {
  const card = within(screen.getByRole("article", { name }));
  fireEvent.click(
    card.getByRole("button", { name: /^(?:Type in the quote|Answer four questions|Go on with)/ }),
  );
  return within(card.getByRole("dialog", { name }));
}
/** The browser takes the window's step out of its history a moment later. */
async function closeWindow() {
  const isBack = new Promise((resolve) =>
    window.addEventListener("popstate", resolve, { once: true }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await act(async () => void (await isBack));
}

/** Its words say what a press does. */
const goButton = () => screen.getByRole("button", { name: /^(?:Go|Check|Ask|Checking)$/ });
/** True when the box looks like a number plate. */
const looksLikePlate = () => box().closest("[data-look]")!.getAttribute("data-look") === "plate";

const box = () => screen.getByRole("textbox", { name: /number plate$/ });

function say(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.click(goButton());
}

async function startCheck(audit: VehicleAuditResponse = SAMPLE_AUDIT) {
  const fetchMock = mockApiFetch(audit);
  render(<Home />);
  checkPlate();
  const card = await screen.findByRole("article", { name: /^Result for/ });
  return { fetchMock, card };
}

const lastTurn = () => screen.getAllByTestId("chat-turn").at(-1)!;

const turnNames = () =>
  screen.getAllByTestId("chat-turn").map((turn) => turn.getAttribute("aria-label"));

const page = (mode: "visible" | "hidden") => (
  <Activity mode={mode}>
    <Home />
  </Activity>
);

beforeEach(async () => {
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
  vi.restoreAllMocks();
  await finishSteps();
});

describe("the start of the chat", () => {
  it("says in one short line what it helps with", () => {
    render(<Home />);
    expect(
      screen.getByText("Help with buying, repairing or returning a used car."),
    ).toBeInTheDocument();
  });

  it("has one main heading, and one box that looks like a number plate", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "What do you need help with?",
    );
    expect(screen.getAllByRole("textbox")).toEqual([box()]);
    expect(looksLikePlate()).toBe(true);
    expect(goButton()).toHaveAccessibleName("Go");
    expect(box()).toHaveAccessibleName("Ask a question, or type a number plate");
  });

  it.each([
    ["", true, "Go"],
    ["YP", true, "Go"],
    ["AB12", true, "Go"],
    ["Yp17 kri", true, "Check"],
    ["YP17 FIX", true, "Check"],
    ["yp17 kri", true, "Check"],
    ["VIP 1", true, "Check"],
    ["Is this", false, "Ask"],
    ["Has YP17 KRI failed?", false, "Ask"],
    ["P2002", false, "Ask"],
  ])("with %j in the box, looks like a plate: %s, and the button says %s", (text, plate, words) => {
    render(<Home />);
    fireEvent.change(box(), { target: { value: text } });
    expect(looksLikePlate()).toBe(plate);
    expect(goButton()).toHaveAccessibleName(words);
  });

  it("checks an old style of plate, and lets the records say what is wrong with it", async () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    say("VIP 1");
    await waitFor(() =>
      expect(sent(fetchMock, "/audit")).toEqual([{ registrationNumber: "VIP1" }]),
    );
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("keeps the person in the box when their first question moves it", async () => {
    mockAnswers([() => Response.json({ ...RUN, summary: "It is a filter." })]);
    render(<Home />);
    box().focus();
    fireEvent.change(box(), { target: { value: "What does P2002 mean?" } });
    fireEvent.submit(box().closest("form")!);
    await screen.findByText("It is a filter.");
    expect(box()).toHaveFocus();
    expect(looksLikePlate()).toBe(false);
    fireEvent.change(box(), { target: { value: "YP17 KRI" } });
    expect(looksLikePlate()).toBe(true);
    expect(goButton()).toHaveAccessibleName("Check");
  });

  it("keeps a question that the person starts while we read the records", async () => {
    const fetchMock = mockApiFetch();
    const respond = fetchMock.getMockImplementation()!;
    let answer = () => {};
    const wait = new Promise<void>((resolve) => (answer = resolve));
    fetchMock.mockImplementation(async (input, init) => {
      if (String(input).endsWith("/audit")) await wait;
      return respond(input, init);
    });
    render(<Home />);
    checkPlate();
    expect(box()).toHaveValue("YP17 KRI");
    box().focus();
    fireEvent.change(box(), { target: { value: "Is it a good buy?" } });
    answer();
    await screen.findByRole("article", { name: /^Result for/ });
    expect(box()).toHaveValue("Is it a good buy?");
    expect(box()).toHaveFocus();
  });

  it.each(["Yp17 kri", "YP17 KRI.", "check yp17 kri", "yp17, kri"])(
    "checks %j as a plate, sends it to no AI, and empties the box",
    async (text) => {
      const fetchMock = mockApiFetch();
      render(<Home />);
      say(text);
      await screen.findByRole("article", { name: /^Result for/ });
      expect(sent(fetchMock, "/audit")).toEqual([{ registrationNumber: "YP17KRI" }]);
      await pause();
      expect(sent(fetchMock, "/stream")).toEqual([]);
      expect(box()).toHaveValue("");
    },
  );

  it("asks what the person means when the words can be a plate or a question", async () => {
    const fetchMock = mockAnswers([() => Response.json({ ...RUN, summary: "It is the logbook." })]);
    render(<Home />);
    say("V5C");
    expect(screen.getByRole("alert")).toHaveTextContent("Is “V5C” a number plate or a question?");
    await pause();
    expect(sent(fetchMock, "/audit")).toEqual([]);
    expect(sent(fetchMock, "/stream")).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Ask the question" }));
    expect(await screen.findByText("It is the logbook.")).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toEqual([{ message: "V5C" }]);
    expect(sent(fetchMock, "/audit")).toEqual([]);
  });

  it("checks an unclear plate when the person says that it is one", async () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    say("123 ABC");
    fireEvent.click(screen.getByRole("button", { name: "Check the number plate" }));
    await waitFor(() =>
      expect(sent(fetchMock, "/audit")).toEqual([{ registrationNumber: "123ABC" }]),
    );
    expect(screen.queryByText(/a number plate or a question/)).toBeNull();
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("tries the plate that failed again, and not the question that is in the box by then", async () => {
    const fetchMock = mockApiFetch();
    let fail = () => {};
    const wait = new Promise<void>((resolve) => (fail = resolve));
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) => {
      if (!String(input).endsWith("/audit")) return respond(input, init);
      await wait;
      return new Response("{}", { status: 503 });
    });
    render(<Home />);
    checkPlate();
    fireEvent.change(box(), { target: { value: "Is it a good buy?" } });
    fail();
    await screen.findByRole("alert");
    expect(box()).not.toBeInvalid();
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    await waitFor(() => expect(sent(fetchMock, "/audit")).toHaveLength(2));
    expect(sent(fetchMock, "/audit")[1]).toEqual({ registrationNumber: "YP17KRI" });
    expect(box()).toHaveValue("Is it a good buy?");
  });

  it("checks the open car again when the person types its plate after Change car", async () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    checkPlate();
    fireEvent.click(await screen.findByRole("button", { name: "Change car" }));
    say("YP17 KRI");
    await waitFor(() => expect(sent(fetchMock, "/audit")).toHaveLength(2));
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("uses no internal names or shortened law names", () => {
    const { container } = render(<Home />);
    expect(container.textContent).not.toMatch(
      /JEV|AG-UI|\bAPIs?\b|\bagents?\b|deterministic|copilot|CRA|\bs\.\d|verif/i,
    );
  });

  it("asks for a number plate, and puts the person in that box, when there is none", () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    fireEvent.click(goButton());

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a number plate");
    expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
    expect(box()).toHaveFocus();
    expect(box()).toBeInvalid();
    expect(sent(fetchMock, "/audit")).toEqual([]);
  });

  it("explains a plate that was not found, keeps it, and offers another try", async () => {
    const error = "We could not find that number plate. Check it and try again.";
    vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(Response.json({ error }, { status: 404 })),
    );
    render(<Home />);
    checkPlate("ZZ99 ZZZ");

    expect(await screen.findByRole("alert")).toHaveTextContent(error);
    expect(box()).toHaveValue("ZZ99 ZZZ");
    expect(screen.getByRole("button", { name: /^Try again/ })).toBeEnabled();
    expect(screen.queryByTestId("chat-turn")).toBeNull();
  });

  const SOURCE = {
    unknown: /Each result says where its records come from\./,
    real: /The records come from DVLA and DVSA\./,
    sample: /The cars and their records are made up\./,
  };

  /** The only sentences about the records that the page always has: step 1 of "How answers are made" (#527). */
  const ALWAYS_THERE =
    "The car's details come from DVLA, and its MOT tests come from DVSA. Each result says where its records come from.";
  /** What the rest of the page says. */
  function restOfThePage() {
    const parts = document.body.textContent!.split(ALWAYS_THERE);
    expect(parts).toHaveLength(2);
    return parts.join(" ");
  }
  const NAMES_A_SOURCE = /comes? from (DVLA|DVSA)/;

  /** The answer to "which cars are made up?": a list, or null for a failed request. */
  function answerSampleCars(answer: () => Promise<string[] | null>) {
    mockApiFetch();
    return vi.spyOn(api, "GET").mockImplementation(async () => {
      const plates = await answer();
      return { data: plates ? { plates } : undefined } as never;
    });
  }

  it("says when only made-up cars are available, and checks one with a single press", async () => {
    answerSampleCars(() => Promise.resolve(["YP17 KRI", "MK15 CLI"]));
    render(<Home />);
    expect(await screen.findByText("For testing: made-up cars only.")).toBeInTheDocument();
    expect(screen.getByText(SOURCE.sample)).toBeInTheDocument();
    expect(screen.queryByText(SOURCE.real)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try MK15 CLI" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try YP17 KRI" }));
    expect(await screen.findByRole("article", { name: "Result for YP17KRI" })).toBeInTheDocument();
  });

  it("names DVLA and DVSA only once it knows that real records are used", async () => {
    let answer: (plates: string[]) => void = () => {};
    answerSampleCars(() => new Promise((resolve) => (answer = resolve)));
    render(<Home />);
    expect(restOfThePage()).toMatch(SOURCE.unknown);
    expect(restOfThePage()).not.toMatch(NAMES_A_SOURCE);
    answer([]);
    expect(await screen.findByText(SOURCE.real)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Try / })).not.toBeInTheDocument();
  });

  it("keeps what it knows about made-up cars when a later answer fails", async () => {
    let asked = 0;
    let failed = false;
    answerSampleCars(async () => {
      if (++asked === 1) return ["YP17 KRI"];
      failed = true;
      return null;
    });
    const { rerender } = render(page("visible"));
    await screen.findByText(SOURCE.sample);
    rerender(page("hidden"));
    rerender(page("visible"));
    await waitFor(() => expect(failed).toBe(true));
    await pause();
    expect(screen.getByText(SOURCE.sample)).toBeInTheDocument();
  });

  it("makes no claim about the records when the answer fails", async () => {
    const asked = answerSampleCars(() => Promise.reject(new TypeError("offline")));
    render(<Home />);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await pause();
    expect(restOfThePage()).toMatch(SOURCE.unknown);
    expect(restOfThePage()).not.toMatch(NAMES_A_SOURCE);
  });

  it("can check again after someone leaves the page during a check and comes back", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );
    const { rerender } = render(page("visible"));
    checkPlate();
    expect(goButton()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Checking the records for YP17KRI...");
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This check stopped when you left this page.",
    );
    expect(goButton()).toBeEnabled();
    expect(screen.getByRole("button", { name: /^Try again/ })).toBeEnabled();
  });

  it("switches from dark to light and keeps the choice", () => {
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("kerbscope-theme")).toBe("light");
  });
});

describe("the car result", () => {
  it("shows what a buyer needs first", async () => {
    const { fetchMock, card } = await startCheck();
    expect(sent(fetchMock, "/audit")).toEqual([{ registrationNumber: "YP17KRI" }]);
    expect(screen.getByText("Check YP17KRI")).toBeInTheDocument();
    expect(card).toHaveTextContent("2017 Ford Fiesta");
    expect(within(card).getByTestId("verdict-icon")).toHaveAttribute("data-tone", "warning");
    // The list of items says it, so a sentence that only counts them is left out.
    expect(card).not.toHaveTextContent("recorded 7 items");
    // The dangerous item is last on the record, and must not wait in the window.
    expect(
      within(card).getByRole("list", { name: "On the last MOT" }).children[0],
    ).toHaveTextContent("Item 7 dangerous defect");
    expect(within(card).getByRole("list", { name: "At a glance" })).toHaveTextContent(
      "Mileage, no drop found",
    );
    expect(card).toHaveTextContent(/We did not check for money owed on the car/);
    expect(card).toHaveTextContent("An illustration, not this car.");
    expect(card).toHaveTextContent("3 more items are in the details.");
    expect(within(card).getByRole("button", { name: "View details (7)" })).toBeInTheDocument();
    expect(within(card).queryByRole("button", { name: /quote|bought/i })).toBeNull();
  });

  it("opens every item, the seller's questions and the checklist in the window", async () => {
    const { fetchMock, card } = await startCheck({
      ...SAMPLE_AUDIT,
      vehicle: { ...SAMPLE_AUDIT.vehicle, dateOfLastV5CIssued: todayInUk() },
    });
    expect(within(card).getByRole("region", { name: "New logbook" })).toHaveTextContent(
      /Its record does not say which\..*Why did DVLA issue a new logbook on/,
    );
    fireEvent.click(within(card).getByRole("button", { name: "View details (7)" }));
    const details = within(screen.getByRole("dialog"));
    expect(details.getByRole("list", { name: "MOT items in full" }).children).toHaveLength(7);
    for (const name of ["Mileage over time", "Questions for the seller", "Full records"])
      expect(details.getByRole("heading", { name })).toBeInTheDocument();
    expect(details.getByText(/^Why did DVLA issue a new logbook on/)).toBeInTheDocument();

    fireEvent.click(details.getByRole("button", { name: "Checklist" }));
    const vin = details.getByRole("checkbox", {
      name: "The VIN and the engine number match the logbook.",
    });
    fireEvent.click(vin);
    expect(vin).toBeChecked();
    // Closing takes a step out of the browser's history, a moment later.
    const close = async () => {
      const wentBack = new Promise((resolve) =>
        window.addEventListener("popstate", resolve, { once: true }),
      );
      fireEvent.click(details.getByRole("button", { name: "Close" }));
      await act(() => wentBack);
    };
    await close();
    fireEvent.click(within(card).getByRole("button", { name: "View details (7)" }));
    expect(
      details.getByRole("checkbox", { name: "The VIN and the engine number match the logbook." }),
    ).toBeChecked();
    await close();
    expect(fetchMock.mock.calls.flat().join()).not.toContain("viewing");
    window.localStorage.removeItem("kerbscope-viewing");
  });

  it("shows a car and the shape of the card while it gets the records", async () => {
    mockApiFetch();
    render(<Home />);
    checkPlate();
    const waiting = screen.getByTestId("car-waiting");
    expect(waiting).toHaveTextContent("Checking this car's records");
    // The box above has the plate. Only the words for a screen reader say it again.
    expect(waiting).not.toHaveTextContent(/YP17/);
    expect(screen.getByText(/^Checking the records for YP17.?KRI/)).toHaveClass("sr-only");
    await screen.findByRole("article", { name: /^Result for/ });
    expect(screen.queryByTestId("car-waiting")).toBeNull();
  });

  it("explains one MOT item in our own words, without asking an AI", async () => {
    const { fetchMock } = await startCheck();
    fireEvent.click(
      screen.getByRole("button", { name: /^What does this mean\? Nearside front brake disc/ }),
    );
    expect(lastTurn()).toHaveTextContent("It is something to watch, or to fix in the future.");
    expect(lastTurn()).toHaveTextContent("Front left, as you sit in the car facing forwards.");
    expect(lastTurn()).toHaveTextContent("Can I see the bill?");
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it.each(["general", "unknown"])(
    "offers no car shortcut for an unplaced %s item",
    async (zone) => {
      const { card } = await startCheck({
        ...SAMPLE_AUDIT,
        motHistory: [
          {
            ...SAMPLE_AUDIT.motHistory[1]!,
            defects: [{ text: "Seat belt frayed", severity: "ADVISORY", zone }],
          },
        ],
      });
      fireEvent.click(within(card).getByRole("button", { name: /What does this mean/ }));
      expect(within(lastTurn()).getByRole("article", { name: "Answer" })).toBeInTheDocument();
      expect(within(lastTurn()).queryByRole("button", { name: "See it on the car" })).toBeNull();
    },
  );

  it("opens the item from the answer using its ID after sorting by severity", async () => {
    const view = vi.spyOn(viewer, "Car3dView").mockReturnValue(<div />);
    const { card } = await startCheck();
    fireEvent.click(
      within(card).getByRole("button", { name: /What does this mean.*Nearside front brake/ }),
    );
    expect(view).not.toHaveBeenCalled();
    fireEvent.click(within(lastTurn()).getByRole("button", { name: "See it on the car" }));
    const { selectedId, items } = view.mock.calls[0]![0];
    expect(selectedId).toBe("1002-0");
    expect(items.find((i) => i.id === selectedId)?.label).toMatch(/Nearside front brake disc/);
    expect(items[0]?.id).not.toBe(selectedId);
  });

  it("keeps the car that the fault answer came from after another check", async () => {
    const view = vi.spyOn(viewer, "Car3dView").mockReturnValue(<div />);
    const { card, fetchMock } = await startCheck();
    fireEvent.click(within(card).getAllByRole("button", { name: /What does this mean/ })[0]!);
    const open = within(lastTurn()).getByRole("button", { name: "See it on the car" });
    fetchMock.mockImplementationOnce(async () =>
      Response.json({
        ...SAMPLE_AUDIT,
        vehicle: { ...SAMPLE_AUDIT.vehicle, registrationNumber: "LD21VWI" },
        motHistory: [],
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change car" }));
    checkPlate("LD21 VWI");
    await screen.findByRole("article", { name: "Result for LD21VWI" });
    fireEvent.click(open);
    expect(screen.getByRole("dialog", { name: /YP17KRI/ })).toBeInTheDocument();
    expect(view.mock.calls[0]![0].items.length).toBeGreaterThan(0);
  });

  it("keeps a seventh serious item in the six pins with its full list number", async () => {
    const view = vi.spyOn(viewer, "Car3dView").mockReturnValue(<div />);
    const defects = Array.from({ length: 7 }, (_, i) => ({
      text: "Offside front brake disc worn " + (i + 1),
      severity: "MAJOR",
      zone: "front_right_brake",
    }));
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [{ ...SAMPLE_AUDIT.motHistory[1]!, defects }],
    });
    fireEvent.click(within(card).getAllByRole("button", { name: /What does this mean/ })[6]!);
    fireEvent.click(within(lastTurn()).getByRole("button", { name: "See it on the car" }));
    const { selectedId, items } = view.mock.calls[0]![0];
    expect(items).toHaveLength(6);
    expect(selectedId).toBe("1002-6");
    expect(items.at(-1)).toMatchObject({ id: selectedId, number: 7 });
    expect(screen.getByRole("list", { name: "MOT items in full" }).children).toHaveLength(7);
  });

  it("says that the mileage and the MOT were not checked when no history was read", async () => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [],
      motHistoryRead: false,
      provenance: { vehicleSource: "live-production", motSource: "unconfigured" },
    });
    expect(within(card).getByTestId("verdict-icon")).toHaveAttribute("data-tone", "neutral");
    expect(card).toHaveTextContent("MOT history could not be checked.");
    expect(card).not.toHaveTextContent(/did not go down|No MOT defects/);
  });

  it("shows the all clear only for a car with nothing to report", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [older!, { ...latest!, defects: [] }],
    });
    expect(within(card).getByTestId("verdict-icon")).toHaveAttribute("data-tone", "clear");
    expect(within(card).getByRole("button", { name: "View details" })).toBeInTheDocument();
    expect(within(card).queryByRole("list", { name: "On the last MOT" })).toBeNull();
  });

  it("does not list a tester's note as a fault", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [
        older!,
        {
          ...latest!,
          defects: [
            {
              text: "Front brake disc worn (1.1.14 (a) (ii))",
              severity: "ADVISORY",
              zone: "brakes",
            },
            {
              text: "Undertray fitted",
              severity: "ADVISORY",
              zone: "general",
              note: "PartNotSeen",
            },
          ],
        },
      ],
    });
    expect(within(card).getByRole("list", { name: "On the last MOT" }).children).toHaveLength(1);
    expect(card).not.toHaveTextContent("1.1.14");
    const notes = within(card).getByRole("heading", {
      name: "Notes from the tester",
    }).parentElement!;
    expect(notes).toHaveTextContent("Undertray fitted");
    expect(notes).toHaveTextContent("These are not faults.");
  });

  it("never hides a serious item, and puts a dangerous one first", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const item = (text: string, severity: string) => ({ text, severity, zone: "general" });
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [
        older!,
        {
          ...latest!,
          result: "FAILED",
          defects: [
            item("Worn wiper", "ADVISORY"),
            ...["A", "B", "C", "D"].map((name) => item(`Major ${name}`, "MAJOR")),
            item("Brake pipe burst", "DANGEROUS"),
          ],
        },
      ],
    });
    const items = [...within(card).getByRole("list", { name: "On the last MOT" }).children];
    expect(items.map((li) => li.querySelector("p")!.textContent)).toEqual([
      "Brake pipe burst",
      "Major A",
      "Major B",
      "Major C",
      "Major D",
    ]);
    expect(within(card).getByRole("button", { name: "View details (6)" })).toBeInTheDocument();
  });

  it("lists what a failed test found before the car passed", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [
        older!,
        {
          ...latest!,
          testNumber: "1001b",
          result: "FAILED",
          defects: [{ text: "Brake pipe burst", severity: "DANGEROUS", zone: "brakes" }],
        },
        { ...latest!, defects: [] },
      ],
    });
    const failed = within(card).getByRole("heading", {
      name: /^On the failed test/,
    }).parentElement!;
    expect(failed).toHaveTextContent("Brake pipe burst");
    expect(failed).toHaveTextContent("Dangerous");
  });

  it.each([
    ["the latest test was a fail", { motStatus: "Valid" }, "FAILED"],
    ["DVLA says that it is not valid", { motStatus: "Not valid" }, "PASSED"],
  ])("does not say that the MOT is valid when %s", async (_case, vehicle, result) => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      vehicle: { ...SAMPLE_AUDIT.vehicle, ...vehicle },
      motHistory: [older!, { ...latest!, result, defects: [] }],
    });
    expect(card).not.toHaveTextContent("The MOT is valid until");
  });

  it.each([
    ["ProbablyCompliant", "Probably meets the ULEZ standard, based on its age."],
    ["Unknown", "Euro emissions status is not recorded by DVLA."],
  ] as const)("shows a ULEZ status of %s once, with TfL's link", async (ulezStatus, ulezReason) => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      verification: {
        ...SAMPLE_AUDIT.verification,
        ulezStatus,
        ulezCompliant: false,
        ulezReason,
      },
    });
    expect(card.textContent.split(ulezReason)).toHaveLength(2);
    expect(
      within(card).getByRole("link", { name: "Check this car on TfL's website" }),
    ).toHaveAttribute("href", "https://tfl.gov.uk/modes/driving/check-your-vehicle/");
  });

  it("says that a car below the ULEZ standard has running costs to check", async () => {
    const [older, latest] = SAMPLE_AUDIT.motHistory;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [older!, { ...latest!, defects: [] }],
      verification: {
        ...SAMPLE_AUDIT.verification,
        ulezStatus: "NotCompliant",
        ulezCompliant: false,
        ulezReason: "It does not meet the ULEZ standard.",
      },
    });
    expect(card).toHaveTextContent("Worth viewing, but check the running costs");
    expect(card).toHaveTextContent("It does not meet the ULEZ standard.");
  });

  it("does not claim a mileage check with only one reading", async () => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: SAMPLE_AUDIT.motHistory.slice(0, 1),
    });
    expect(card).not.toHaveTextContent("The mileage did not go down");
    expect(card).toHaveTextContent("There are not enough mileage readings to compare.");
  });

  it("shows the picture that matches the car", async () => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      vehicle: { ...SAMPLE_AUDIT.vehicle, make: "NISSAN", model: "QASHQAI", bodyArchetype: "suv" },
    });
    expect(card.querySelector("img")!.src).toContain("nissan-qashqai");
  });

  it("says that an MOT ran out even when old faults exist", async () => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      vehicle: { ...SAMPLE_AUDIT.vehicle, motStatus: "Not valid", motExpiryDate: "2024-03-14" },
      motHistory: SAMPLE_AUDIT.motHistory.slice(0, 1),
    });
    expect(card).toHaveTextContent("The MOT is not valid.");
    expect(card).not.toHaveTextContent("The MOT is valid until");
  });
});

const RECALLS: VehicleAuditResponse["modelRecalls"] = {
  status: "Ready",
  model: "FIESTA",
  readOn: "2026-12-26",
  items: [1, 2, 3].map((number) => ({
    number: `R/2020/00${number}`,
    launchedOn: "2020-01-08",
    listedFor: ["FIESTA", "FIESTA ST"],
    defect: `Fault ${number}. ${"The steering may get hard to turn. ".repeat(12)}`.trim(),
    remedy: "Replace the steering column.",
    vehicleCount: number === 1 ? 1 : null,
    saysDoNotDrive: number === 1,
    hasBuildDates: number !== 3,
  })),
};
const recallCard = () => screen.findByRole("article", { name: /^Recalls for/ });

describe("safety recalls", () => {
  it("opens from the car's result, with this car first and every recall in the window", async () => {
    const { fetchMock, card } = await startCheck({
      ...SAMPLE_AUDIT,
      recall: "Unknown",
      modelRecalls: RECALLS,
    });
    expect(within(card).getByRole("list", { name: "At a glance" })).toHaveTextContent(
      "Outstanding recallNot stated by DVSA",
    );
    fireEvent.click(within(card).getByRole("button", { name: "Safety recalls" }));
    const recalls = await recallCard();
    expect(within(recalls).getByRole("heading", { level: 2 })).toHaveTextContent(
      "DVSA does not say if this car has a recall that still needs fixing",
    );
    expect(within(recalls).getByRole("link")).toHaveAttribute(
      "href",
      "https://www.gov.uk/check-vehicle-recall",
    );
    expect(recalls).toHaveTextContent("3 recalls may apply to a Fiesta of this age");
    const shown = within(recalls).getByRole("list", { name: "Recalls" });
    // Only the one that says "do not drive", with all its words. The window has the others.
    expect(shown.children).toHaveLength(1);
    expect(shown.children[0]).toHaveTextContent(/^DVSA's record says: do not drive.*1 vehicle/);
    expect(shown).not.toHaveTextContent("...");

    fireEvent.click(within(recalls).getByRole("button", { name: "View details (3)" }));
    const all = within(screen.getByRole("dialog")).getByRole("list", { name: "All recalls" });
    expect(all.children).toHaveLength(3);
    expect(all).not.toHaveTextContent("...");
    expect(all.children[2]).toHaveTextContent("DVSA lists it for: Fiesta, Fiesta ST.");
    expect(all.children[2]).toHaveTextContent("DVSA gives no build dates");
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("starts again with a recalls card open, also in a browser without the popover", async () => {
    const { showPopover, hidePopover } = HTMLElement.prototype;
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
    try {
      const { card } = await startCheck({
        ...SAMPLE_AUDIT,
        recall: "Unknown",
        modelRecalls: RECALLS,
      });
      fireEvent.click(within(card).getByRole("button", { name: "Safety recalls" }));
      const recalls = await recallCard();
      const explain = within(recalls).getAllByRole("button", { name: "How we match recalls" });
      fireEvent.click(explain.at(-1)!);
      fireEvent.click(screen.getByRole("button", { name: "Start again" }));
      expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
    } finally {
      Object.assign(HTMLElement.prototype, { showPopover, hidePopover });
    }
  });

  it("puts a recall on this car first, in the result and on the card", async () => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: SAMPLE_AUDIT.motHistory.map((test) => ({ ...test, defects: [] })),
      recall: "Outstanding",
      modelRecalls: RECALLS,
    });
    expect(card).toHaveTextContent("Ask for the safety recall to be fixed before you buy");
    say("Any recalls on this car?");
    const recalls = await recallCard();
    expect(recalls).toHaveTextContent("This car has a safety recall that still needs fixing");
    expect(recalls).toHaveTextContent("Ask the seller to have it fixed first");
    // The list is in the window, so the card itself has to carry the worst of it.
    expect(recalls).toHaveTextContent(
      "For some cars like this one, DVSA's record says: do not drive",
    );
    expect(within(recalls).queryByRole("list", { name: "Recalls" })).toBeNull();
    expect(within(recalls).getByRole("button", { name: "View details (3)" })).toBeInTheDocument();
  });

  it.each<[string, Partial<VehicleAuditResponse>, RegExp, RegExp]>([
    [
      "DVSA's plain no",
      { recall: "NoneOutstanding", modelRecalls: RECALLS },
      /DVSA's record shows no recall that still needs fixing/,
      /may have been fixed already/,
    ],
    [
      "no recall for the model",
      { recall: "Unknown", modelRecalls: { ...RECALLS, items: [] } },
      /DVSA does not say/,
      /We could not match a recall in DVSA's list to a Fiesta of this age.*There may still be one/,
    ],
    [
      "a model that is not in the list",
      { modelRecalls: { status: "ModelNotFound", model: null, readOn: "2026-12-26", items: null } },
      /DVSA does not say/,
      /We could not match this car to a model/,
    ],
    [
      "no copy of the list",
      { modelRecalls: { status: "Unavailable", model: null, readOn: null, items: null } },
      /DVSA does not say/,
      /We could not read DVSA's list of recalls just now/,
    ],
    ["an older API", {}, /DVSA does not say/, /We could not read DVSA's list of recalls just now/],
    [
      "records that could not be read",
      { motHistory: [], motHistoryRead: false, modelRecalls: RECALLS },
      /We could not read what DVSA says about recalls on this car/,
      /3 recalls may apply/,
    ],
  ])("says what is known with %s", async (_, change, about, model) => {
    const { card } = await startCheck({ ...SAMPLE_AUDIT, ...change });
    fireEvent.click(within(card).getByRole("button", { name: "Safety recalls" }));
    const recalls = await recallCard();
    expect(recalls).toHaveTextContent(about);
    expect(recalls).toHaveTextContent(model);
    // The day of DVSA's list, whenever we have a list: an old one can miss a new recall.
    const readOn = "modelRecalls" in change ? change.modelRecalls?.readOn : null;
    const day = "From DVSA's recall file, read on 26 December 2026";
    if (readOn) expect(recalls).toHaveTextContent(day);
    else expect(recalls).not.toHaveTextContent("From DVSA's recall file");
  });

  it("asks which car, then answers without an AI", async () => {
    const fetchMock = mockApiFetch({ ...SAMPLE_AUDIT, modelRecalls: RECALLS });
    render(<Home />);
    say("Does it have any recalls?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "Which car is it? Enter its number plate below, and we will check its recalls.",
    );
    checkPlate();
    expect(await recallCard()).toHaveTextContent("3 recalls may apply");
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("checks another car that the question names", async () => {
    const fetchMock = mockApiFetch({ ...SAMPLE_AUDIT, modelRecalls: RECALLS });
    render(<Home />);
    say("Has YP17 KRI been recalled?");
    expect(await recallCard()).toBeInTheDocument();
    expect(sent(fetchMock, "/audit")).toEqual([{ registrationNumber: "YP17KRI" }]);
    expect(sent(fetchMock, "/stream")).toEqual([]);
    say("Any recalls?");
    expect(await screen.findByRole("article", { name: /^Recalls for .* 2$/ })).toBeInTheDocument();
  });

  const history = (change: object = {}) =>
    Response.json({ ...RUN, handoff: from("mot-history-analyst"), ...change });
  /** The API's answer when it chooses the recall card. */
  const recallAnswer = (change: object = {}) => history({ showsRecallCard: true, ...change });
  const offTopic = () =>
    Response.json({ ...RUN, status: "OffTopic", summary: "I can only help with used cars." });

  async function openCar(answer: () => Response) {
    const fetchMock = mockAnswers([answer]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    return fetchMock;
  }

  it("never shows the open car's recalls for a washing machine", async () => {
    const fetchMock = await openCar(offTopic);
    say("Any recalls on my washing machine?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "I can only help with used cars.",
    );
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  const NOTE = "This is about the Ford Fiesta, YP17KRI. For another car, type its number plate.";

  it("says which car the card is about when the assistant chose it, and reads that out", async () => {
    await openCar(() => recallAnswer());
    say("Any recalls on my Golf?");
    expect(await recallCard()).toHaveTextContent(NOTE);
    expect(screen.getByRole("status")).toHaveTextContent(`above the question box. ${NOTE}`);
  });

  it("adds no such words to a card that our own code shows at once", async () => {
    await openCar(() => history());
    say("Any recalls on this car?");
    expect(await recallCard()).not.toHaveTextContent("For another car");
    expect(screen.getByRole("status")).not.toHaveTextContent("For another car");
  });

  it("shows the recall card when the assistant says that the question is about the car", async () => {
    const fetchMock = await openCar(() => recallAnswer({ summary: "MOT sentence." }));
    say("Any recalls on thsi car?");
    expect(await recallCard()).toBeInTheDocument();
    expect(screen.queryByText("MOT sentence.")).toBeNull();
    expect(sent(fetchMock, "/stream")).toEqual([
      { message: "Any recalls on thsi car?", registrationNumber: "YP17KRI", recallQuestion: true },
    ]);
  });

  it("shows the answer when the API does not choose the recall card", async () => {
    // The API chooses, so the page must not put the card in place of its answer.
    await openCar(() => history({ summary: "MOT sentence." }));
    say("Any recalls on thsi car?");
    expect(await screen.findByText("MOT sentence.")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
  });

  it("shows the recall card after the person chooses the car's history", async () => {
    const fetchMock = mockAnswers([
      () => Response.json({ ...RUN, status: "TopicNeeded" }),
      () => history(),
    ]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    say("Any recalls on thsi car?");
    fireEvent.click(await screen.findByRole("button", { name: "Car history and MOT" }));
    expect(await recallCard()).toHaveTextContent(NOTE);
    await pause();
    // Its records are open already, so no second question is sent or paid for.
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("asks which car when the assistant says that it is a car question", async () => {
    const fetchMock = mockAnswers([() => recallAnswer({ status: "EvidenceUnavailable" })]);
    render(<Home />);
    say("Any recalls on my Fiesta?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "we will check its recalls",
    );
    checkPlate();
    expect(await recallCard()).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("keeps a refusal, and a question that is not about recalls, as they are", async () => {
    await openCar(() => history({ status: "PolicyBlocked", summary: "We cannot send it." }));
    say("Send the recall complaint to the dealer for me");
    expect(await screen.findByText("We cannot send it.")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
  });

  const frame = (event: string, data: object) =>
    new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  it("shows no early sentences about a car, because the card takes their place", async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    await openCar(
      () =>
        new Response(new ReadableStream<Uint8Array>({ start: (held) => void (stream = held) }), {
          headers: { "Content-Type": "text/event-stream" },
        }),
    );
    say("Is this a good buy?");
    await screen.findByTestId("chat-waiting");
    stream.enqueue(frame("text-delta", { data: { delta: "DVLA (sample data): 2017 FORD" } }));
    await pause();
    expect(screen.queryByText(/2017 FORD/)).toBeNull();
    stream.close();
  });

  it("shows no early words of an answer that the recall card can replace", async () => {
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    await openCar(
      () =>
        new Response(new ReadableStream<Uint8Array>({ start: (held) => void (stream = held) }), {
          headers: { "Content-Type": "text/event-stream" },
        }),
    );
    say("Any recalls on thsi car?");
    await screen.findByTestId("chat-waiting");
    stream.enqueue(frame("text-delta", { data: { delta: "Early MOT words." } }));
    await pause();
    expect(screen.queryByText(/Early MOT words/)).toBeNull();
    stream.enqueue(
      frame("final-result", {
        ...RUN,
        handoff: from("mot-history-analyst"),
        showsRecallCard: true,
      }),
    );
    stream.close();
    expect(await recallCard()).toBeInTheDocument();
  });

  it("leaves a history answer to another question as it is", async () => {
    const fetchMock = await openCar(() => history({ summary: "It passed its last MOT." }));
    say("Is this a good buy?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "It passed its last MOT.",
    );
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
    expect(sent(fetchMock, "/stream")[0]).not.toHaveProperty("recallQuestion");
  });

  it("shows no card for a question that leaving the page stopped, until it is asked again", async () => {
    let asked = 0;
    const fetchMock = mockApiFetch();
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) => {
      if (!String(input).endsWith("/assistant/stream")) return respond(input, init);
      if (asked++) return Promise.resolve(recallAnswer());
      return new Promise<Response>((_resolve, reject) =>
        init?.signal?.addEventListener("abort", () => reject(new Error("stopped"))),
      );
    });
    const { rerender } = render(page("visible"));
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    say("Any recalls on thsi car?");
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(await screen.findByText(/stopped when you left this page/)).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    expect(await recallCard()).toHaveTextContent(NOTE);
  });

  it("keeps the error when the assistant fails", async () => {
    await openCar(() => new Response("", { status: 500 }));
    say("Any recalls on my washing machine?");
    expect(await screen.findByRole("button", { name: /^Try again/ })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: /^Recalls for/ })).toBeNull();
  });
});

const SIMILAR: SimilarCars = {
  status: "Ready",
  model: "FIESTA",
  age: 9,
  year: 2025,
  tests: 116_198,
  failed: 39_495,
  allTests: 2_607_001,
  allFailed: 700_215,
  milesLow: 44_000,
  milesHigh: 79_900,
  parts: [
    { part: "lights", failed: 18_818 },
    { part: "suspension", failed: 13_284 },
    { part: "tyres", failed: 11_131 },
    { part: "brakes", failed: 3_864 },
  ],
  byAge: [
    { age: 8, tests: 1000, failed: 310, allTests: 1000, allFailed: 240 },
    { age: 9, tests: 116_198, failed: 39_495, allTests: 2_607_001, allFailed: 700_215 },
    { age: 10, tests: 1000, failed: 370, allTests: 1000, allFailed: 300 },
  ],
};
const similarCard = () => screen.findByRole("article", { name: /^Similar cars for/ });

describe("report card", () => {
  const reportCard = () => screen.findByRole("article", { name: /^Report card for/ });

  it("opens in the chat with the plate off, and saves what the person chose", async () => {
    const { fetchMock, card } = await startCheck();
    fireEvent.click(within(card).getByRole("button", { name: "Report card" }));
    const report = await reportCard();
    expect(within(report).getByRole("list", { name: "On the card" })).toHaveTextContent(/MOT/);
    expect(report).not.toHaveTextContent("YP17");

    fireEvent.click(within(report).getByRole("button", { name: "Save as a picture" }));
    await within(report).findByText(/^Your report card is ready/);
    expect(saveCard).toHaveBeenLastCalledWith(expect.anything(), "png", false);

    fireEvent.click(within(report).getByRole("button", { name: "View details" }));
    const whole = within(screen.getByRole("dialog"));
    expect(whole.getByRole("article", { name: "Report card" })).toHaveTextContent("Ask the seller");
    fireEvent.click(whole.getByRole("checkbox", { name: "Show the number plate on the card" }));
    expect(whole.getByRole("article", { name: "Report card" })).toHaveTextContent("YP17");
    fireEvent.click(whole.getByRole("button", { name: "Save as a PDF" }));
    await waitFor(() => expect(saveCard).toHaveBeenLastCalledWith(expect.anything(), "pdf", true));
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("shows a failed save in the card and the window, and makes one file at a time", async () => {
    let fail = () => {};
    vi.mocked(saveCard).mockClear();
    vi.mocked(saveCard).mockReturnValueOnce(
      new Promise((_, reject) => (fail = () => reject(new Error("no")))),
    );
    const { card } = await startCheck();
    fireEvent.click(within(card).getByRole("button", { name: "Report card" }));
    const report = await reportCard();
    fireEvent.click(within(report).getByRole("button", { name: "View details" }));
    const whole = screen.getByRole("dialog");
    const button = within(whole).getByRole("button", { name: "Save as a PDF" });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(saveCard).toHaveBeenCalled());
    expect(button).toHaveAttribute("aria-disabled", "true");
    fail();
    expect(
      await within(whole).findByText(/^We could not make the report card/),
    ).toBeInTheDocument();
    expect(within(report).getAllByText(/^We could not make the report card/)).toHaveLength(2);
    expect(saveCard).toHaveBeenCalledTimes(1);
  });

  it("keeps the plate off in a new card, whatever the last card showed", async () => {
    const { card } = await startCheck();
    const open = () => fireEvent.click(within(card).getByRole("button", { name: "Report card" }));
    open();
    const first = await reportCard();
    fireEvent.click(within(first).getByRole("checkbox"));
    expect(first).toHaveTextContent("YP17");
    open();
    const second = await screen.findByRole("article", { name: /^Report card for .* 2$/ });
    expect(within(second).getByRole("checkbox")).not.toBeChecked();
    expect(second).not.toHaveTextContent("YP17");
    expect(first).toHaveTextContent("YP17");
  });

  it("says where the results come from, and what a good result leaves out", async () => {
    const latest = SAMPLE_AUDIT.motHistory.at(-1)!;
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      motHistory: [
        {
          ...latest,
          result: "PASSED",
          defects: [
            {
              text: "Nearside front brake disc not visible, covers fitted",
              severity: "ADVISORY",
              zone: "none",
              note: "PartNotSeen",
            },
            {
              text: "Offside front tyre tread depth below requirements",
              severity: "PRS",
              zone: "none",
              note: null,
            },
          ],
        },
      ],
    });
    fireEvent.click(within(card).getByRole("button", { name: "Report card" }));
    const report = await reportCard();
    expect(report).toHaveTextContent(
      /Last MOT result\s*Good\s*Passed, with no faults that were still there\. 1 fault was fixed during the test\. The tester could not see 1 part\./,
    );
    expect(report).toHaveTextContent(/Checked on .*\d{4}\. From live DVLA and DVSA records\./);
  });

  it("sends a question about rights to the assistant, even when it names the card", async () => {
    const { fetchMock } = await startCheck();
    say("Can I reject the car because of the report card?");
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(1));
    expect(screen.queryByRole("article", { name: /^Report card for/ })).toBeNull();
  });

  it("asks which car, then makes the card without an AI", async () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    say("Make me a report card");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "we will make a report card that you can save",
    );
    checkPlate();
    expect(await reportCard()).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });
});

describe("similar cars", () => {
  it("opens from the car's result, with every part and the way we count in the window", async () => {
    const { fetchMock, card } = await startCheck({ ...SAMPLE_AUDIT, similarCars: SIMILAR });
    fireEvent.click(within(card).getByRole("button", { name: "Similar cars" }));
    const similar = await similarCard();
    expect(within(similar).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Cars like this Fiesta",
    );
    expect(similar).toHaveTextContent(
      "Based on 116,198 full MOT tests of 9 year old Fiestas in 2025.",
    );
    expect(similar).toHaveTextContent("About 1 in 3 failed their MOT first time");
    expect(
      within(similar).getByRole("list", { name: "Failed their MOT first time" }),
    ).toHaveTextContent("Fiesta, 9 years old34%All cars, 9 years old27%");
    expect(similar).toHaveTextContent("It does not say that this car has these faults.");
    expect(
      within(similar).getByRole("list", { name: "Parts they failed on" }).children,
    ).toHaveLength(3);

    // One scale: the length of every bar is its share of a hundred, so 16% is never longer than 34%.
    const bars = [...similar.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(bars).toHaveLength(5);
    for (const bar of bars) {
      const shown = Number(/(\d+)%/.exec(bar.closest("li")!.textContent)![1]);
      const { width } = (bar.firstElementChild as HTMLElement).style;
      expect(Math.round(Number.parseFloat(width))).toBe(shown);
    }

    fireEvent.click(within(similar).getByRole("button", { name: "View details" }));
    const details = screen.getByRole("dialog");
    expect(
      within(details).getByRole("list", { name: "Parts they failed on" }).children,
    ).toHaveLength(4);
    expect(
      within(details).getByRole("img", { name: /At 10: Fiesta 37%, all cars 30%/ }),
    ).toBeInTheDocument();
    expect(details).toHaveTextContent(
      "At 10 years old, 37% of these cars failed their MOT first time.",
    );
    expect(details).toHaveTextContent("Open Government Licence v3.0");
    fireEvent.click(within(details).getByRole("button", { name: "Close" }));

    fireEvent.click(within(similar).getByRole("button", { name: "Viewing checklist" }));
    const viewing = screen.getByRole("dialog", { name: "Viewing checklist" });
    expect(within(viewing).getAllByRole("checkbox", { hidden: true }).length).toBeGreaterThan(3);
    expect(within(viewing).getAllByText("Viewing checklist")).toHaveLength(1);
    expect(within(viewing).getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(
      within(viewing).getByRole("heading", {
        level: 3,
        name: /^(?:Other checks|Checks) for any car/,
      }),
    ).toBeVisible();
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it.each<[string, SimilarCars["status"] | undefined, string]>([
    ["no MOT", "NoMot", "This car has no MOT on record yet"],
    ["no age", "AgeNotKnown", "We do not know how old this car is"],
    ["no model name", "ModelNotKnown", "We do not know which model this car is"],
    ["too few tests", "TooFewTests", "We found too few cars like this one"],
    ["no MOT history", "NotRead", "We could not read this car's MOT history"],
    ["an older API", undefined, "We cannot compare this car just now"],
  ])("shows no figures with %s", async (_, status, heading) => {
    const { card } = await startCheck({
      ...SAMPLE_AUDIT,
      similarCars: status && {
        status,
        model: null,
        age: null,
        year: null,
        tests: null,
        failed: null,
        allTests: null,
        allFailed: null,
        milesLow: null,
        milesHigh: null,
        parts: null,
        byAge: null,
      },
    });
    fireEvent.click(within(card).getByRole("button", { name: "Similar cars" }));
    const similar = await similarCard();
    expect(within(similar).getByRole("heading", { level: 2 })).toHaveTextContent(heading);
    expect(similar).not.toHaveTextContent("%");
    expect(within(similar).getByRole("button", { name: "Viewing checklist" })).toBeInTheDocument();
  });

  it("asks which car, then answers without an AI", async () => {
    const fetchMock = mockApiFetch({ ...SAMPLE_AUDIT, similarCars: SIMILAR });
    render(<Home />);
    say("What do cars like this fail on?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "Which car is it? Enter its number plate below, and we will show what similar cars fail their MOT on.",
    );
    checkPlate();
    expect(await similarCard()).toHaveTextContent("About 1 in 3 failed their MOT first time");
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });
});

describe("questions", () => {
  it("sends a question about the chosen car once, and shows the answer and its source", async () => {
    const { fetchMock } = await startCheck();
    say("Is this a good buy?");
    await waitFor(() =>
      expect(lastTurn()).toHaveTextContent("Brake discs significantly and obviously worn"),
    );
    expect(sent(fetchMock, "/stream")).toEqual([
      { message: "Is this a good buy?", registrationNumber: "YP17KRI" },
    ]);
    expect(box()).toHaveValue("");
    expect(within(lastTurn()).getByRole("heading", { level: 2 })).toHaveTextContent(
      "Car history and MOT",
    );
    expect(
      screen.getByRole("link", { name: "DVSA MOT Inspection Manual (s.1.1.14)" }),
    ).toBeInTheDocument();
    expect(lastTurn()).toHaveTextContent(/AI \(claude-haiku-4-5-20251001\) chose/);
    expect(document.body.textContent).not.toMatch(/verified|JEV|AG-UI|\bagents?\b/i);
  });

  it("knows the car it is showing, however the records write its plate", async () => {
    const { fetchMock, card } = await startCheck({
      ...SAMPLE_AUDIT,
      vehicle: { ...SAMPLE_AUDIT.vehicle, registrationNumber: "YP17 KRI" },
    });
    expect(within(card).getByRole("button", { name: "Report card" })).toBeInTheDocument();
    say("Has yp17kri failed an MOT?");
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(1));
    expect(sent(fetchMock, "/stream")[0]).toMatchObject({ registrationNumber: "YP17KRI" });
    expect(sent(fetchMock, "/audit")).toHaveLength(1);
  });

  it("answers a question without a car, and sends no number plate", async () => {
    const fetchMock = mockAnswers([() => Response.json({ ...RUN, summary: "It is a filter." })]);
    render(<Home />);
    say("What does P2002 mean?");
    expect(await screen.findByText("It is a filter.")).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toEqual([{ message: "What does P2002 mean?" }]);
  });

  it("asks which car when a question needs one, then answers the same question", async () => {
    const fetchMock = mockAnswers([
      () =>
        Response.json({
          ...RUN,
          status: "EvidenceUnavailable",
          summary: "No matching source",
          handoff: from("mot-history-analyst"),
        }),
      () => Response.json({ ...RUN, summary: "It passed." }),
    ]);
    render(<Home />);
    say("What did the last MOT find?");
    expect(await screen.findByRole("article", { name: "Answer" })).toHaveTextContent(
      "Which car is it?",
    );
    expect(screen.queryByText("No matching source")).toBeNull();
    await waitFor(() => expect(box()).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Choose a car" }));
    expect(looksLikePlate()).toBe(true);
    // The question is still there.
    say("YP17 KRI");
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
    expect(screen.getByText("About YP17KRI")).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toEqual([
      { message: "What did the last MOT find?" },
      { message: "What did the last MOT find?", registrationNumber: "YP17KRI", topic: "History" },
    ]);
    expect(screen.queryByText(/^Enter the number plate/)).toBeNull();
  });

  it("checks a number plate typed in the question box, then answers what is left", async () => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    say("Has YP17 KRI failed an MOT?");
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(1));
    expect(sent(fetchMock, "/stream")[0]).toMatchObject({ registrationNumber: "YP17KRI" });

    await waitFor(() => expect(screen.getByRole("button", { name: "Ask" })).toBeEnabled());
    say("LD21 VWI");
    await waitFor(() =>
      expect(sent(fetchMock, "/audit").at(-1)).toEqual({ registrationNumber: "LD21VWI" }),
    );
    await waitFor(() =>
      expect(screen.getAllByRole("article", { name: /^Result/ })).toHaveLength(2),
    );
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("keeps the question when the check fails, and asks it after the next good check", async () => {
    const fetchMock = mockApiFetch();
    const respond = fetchMock.getMockImplementation()!;
    let audits = 0;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/audit") && ++audits === 1
        ? new Response("{}", { status: 503 })
        : respond(input, init),
    );
    render(<Home />);
    say("Has YP17 KRI failed an MOT?");
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not check this car");
    expect(box()).toHaveValue("YP17KRI");
    expect(screen.getByText("Then we answer: “Has YP17 KRI failed an MOT?”")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(1));
  });

  it("asks what the person needs when no AI can choose, then answers the same question", async () => {
    const fetchMock = mockAnswers([
      () => Response.json({ ...RUN, status: "TopicNeeded", summary: "For the API" }),
      () => Response.json({ ...RUN, summary: "It passed." }),
    ]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    say("Is this fair?");
    const choices = await screen.findByRole("group", { name: "What do you need help with?" });
    await waitFor(() => expect(choices).toHaveFocus());
    expect(screen.queryByText(/For the API/)).toBeNull();
    fireEvent.click(within(choices).getByRole("button", { name: "Car history and MOT" }));
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
    expect(screen.queryByTestId("topic-choices")).toBeNull();
    expect(sent(fetchMock, "/stream")).toEqual([
      { message: "Is this fair?", registrationNumber: "YP17KRI" },
      { message: "Is this fair?", registrationNumber: "YP17KRI", topic: "History" },
    ]);
  });

  it("asks which car after a topic is chosen, and the old choices go", async () => {
    mockAnswers([
      () => Response.json({ ...RUN, status: "TopicNeeded" }),
      () => Response.json({ ...RUN, summary: "It passed." }),
    ]);
    render(<Home />);
    say("Is this fair?");
    fireEvent.click(await screen.findByRole("button", { name: "Car history and MOT" }));
    expect(screen.queryByTestId("topic-choices")).toBeNull();
    checkPlate();
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
  });

  it.each(["Has LD 21 VWI failed an MOT?", "Has ABZ 1234 failed an MOT?"])(
    "checks the car that %j names, and not the chosen one",
    async (question) => {
      const { fetchMock } = await startCheck();
      say(question);
      await waitFor(() => expect(sent(fetchMock, "/audit")).toHaveLength(2));
      expect(sent(fetchMock, "/audit")[1]).toEqual({
        registrationNumber: question.includes("ABZ") ? "ABZ1234" : "LD21VWI",
      });
    },
  );

  it("shows the car again, with no paid question, when its plate is typed again", async () => {
    const { fetchMock } = await startCheck();
    say("yp17 kri");
    expect(screen.getAllByRole("article", { name: "Result for YP17KRI" })).toHaveLength(2);
    expect(sent(fetchMock, "/stream")).toEqual([]);
    expect(sent(fetchMock, "/audit")).toHaveLength(1);
  });

  it("allows one request at a time, so no answer is thrown away", async () => {
    let answer: (response: Response) => void = () => {};
    const fetchMock = mockAnswers([() => new Promise((resolve) => (answer = resolve))]);
    const respond = fetchMock.getMockImplementation()!;
    let audits = 0;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/audit") && ++audits === 2
        ? new Response("{}", { status: 503 })
        : respond(input, init),
    );
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    say("LD21 VWI");
    await screen.findByRole("alert");
    say("Is this a good buy?");
    for (const button of [
      goButton(),
      screen.getByRole("button", { name: "Change car" }),
      ...screen.getAllByRole("button", { name: /^What does this mean/ }),
    ]) {
      expect(button).toBeDisabled();
    }
    answer(Response.json({ ...RUN, summary: "It passed." }));
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
    expect(screen.queryByTestId("chat-waiting")).toBeNull();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("reads out something new for each MOT item", async () => {
    await startCheck();
    const read = [0, 1].map((index) => {
      fireEvent.click(screen.getAllByRole("button", { name: /^What does this mean/ })[index]!);
      return screen.getByRole("status").textContent;
    });
    expect(new Set(read).size).toBe(2);
  });

  it("opens the form for a topic that needs details, without a second request", async () => {
    const fetchMock = mockAnswers([() => Response.json({ ...RUN, status: "TopicNeeded" })]);
    render(<Home />);
    say("Is this fair?");
    const choices = await screen.findByRole("group", { name: "What do you need help with?" });
    fireEvent.click(within(choices).getByRole("button", { name: "A garage quote" }));
    expect(
      within(lastTurn()).getByRole("button", { name: "Type in the quote" }),
    ).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it.each([
    ["missing-quote-items", "Garage quote"],
    ["missing-cra-input", "Your rights"],
  ])("opens the right tool when the answer is %s", async (reason, name) => {
    mockAnswers([
      () =>
        Response.json({
          ...RUN,
          status: "EvidenceUnavailable",
          verificationReasonCode: reason,
          summary: "The website has no place to enter them yet.",
        }),
    ]);
    render(<Home />);
    say("Can you check this?");
    await waitFor(() =>
      expect(within(lastTurn()).getByRole("article", { name })).toBeInTheDocument(),
    );
    expect(screen.queryByText(/no place to enter/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
  });

  it.each([
    ["Garage quote", "Garage quote"],
    ["Finance offer", "Finance check"],
    ["Your rights", "Your rights"],
    ["Write a letter", "Answer"],
  ])("answers the %s button without a request", (name, article) => {
    const fetchMock = mockApiFetch();
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(within(lastTurn()).getByRole("article", { name: article })).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("checks a garage quote in the chat, with the car already filled in", async () => {
    const { fetchMock } = await startCheck();
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/verifiers/quote-check")
        ? Response.json({
            subtotalExVatGbp: 100,
            vatAmountGbp: 20,
            totalGbp: 120,
            vatDifferenceGbp: 0,
            totalDifferenceGbp: 0,
            result: "NoTotalGiven",
          })
        : respond(input, init),
    );
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    const quote = openWindow("Garage quote");
    expect(quote.getByLabelText("Number plate (optional)")).toHaveValue("YP17KRI");
    fireEvent.change(quote.getByLabelText("What is it for? (optional)"), {
      target: { value: "Front brake discs" },
    });
    fireEvent.change(quote.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.click(quote.getByRole("button", { name: "Check the quote" }));
    expect(
      await quote.findByRole("heading", { name: "The total should be £120.00" }),
    ).toBeInTheDocument();
    expect(
      await quote.findByRole("region", { name: "Your quote and the last MOT" }),
    ).toHaveTextContent("Looks like an MOT item");
    expect(await quote.findByRole("button", { name: "Write the message" })).toBeInTheDocument();

    await closeWindow();
    const card = within(screen.getByRole("article", { name: "Garage quote" }));
    expect(card.getByRole("heading", { name: "The total should be £120.00" })).toBeInTheDocument();
    expect(card.getByText("Our total").closest("div")).toHaveTextContent("£120.00");
    expect(
      card.getByText("Looks like an MOT item", { selector: "dt" }).closest("div"),
    ).toHaveTextContent("1 of 1 line");
    fireEvent.click(card.getByRole("button", { name: "Write a message" }));
    expect(card.getByRole("heading", { name: "Ask the garage" })).toHaveFocus();
    await closeWindow();
    fireEvent.click(card.getByRole("button", { name: "Change the quote" }));
    expect(card.getByLabelText("Price, in pounds")).toHaveValue("100");
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("keeps what the person typed when the window closes, and says so on its button", async () => {
    mockApiFetch();
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    const quote = openWindow("Garage quote");
    fireEvent.change(quote.getByLabelText("Price, in pounds"), { target: { value: "45.50" } });
    await closeWindow();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Go on with the quote" })).toBeInTheDocument();
    expect(openWindow("Garage quote").getByLabelText("Price, in pounds")).toHaveValue("45.50");
  });

  it.each([
    ["#quote", "Garage quote"],
    ["#rights", "Your rights"],
  ])("opens the card that the address %s names, once", async (address, name) => {
    mockApiFetch();
    window.history.replaceState(null, "", `/${address}`);
    const { rerender } = render(page("visible"));
    expect(await screen.findByRole("article", { name })).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    rerender(page("hidden"));
    rerender(page("visible"));
    await pause();
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(1);
  });

  it("opens a card when its address is typed while the chat is open", async () => {
    mockApiFetch();
    render(<Home />);
    await pause();
    window.history.replaceState(null, "", "/#rights");
    act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
    expect(screen.getByRole("article", { name: "Your rights" })).toBeInTheDocument();
    expect(window.location.hash).toBe("");
  });

  it("opens a card from the menu, and keeps the conversation and its car", async () => {
    await startCheck();
    act(() => sendToChat({ topic: "Quote" }));
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(2);
    expect(screen.getByLabelText("Number plate (optional)")).toHaveValue("YP17KRI");
  });

  it("keeps two quotes apart, and opens one from the letter button", () => {
    mockApiFetch();
    const { container } = render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    fireEvent.click(screen.getByRole("button", { name: "Write a letter" }));
    fireEvent.click(within(lastTurn()).getByRole("button", { name: "The garage" }));
    const [first, second] = screen.getAllByLabelText("Price, in pounds");
    fireEvent.change(second!, { target: { value: "50" } });
    expect(first).toHaveValue("");
    openWindow("Garage quote");
    openWindow("Garage quote 2");
    const choices = screen.getAllByRole("radio", { name: "There is no VAT" });
    fireEvent.click(choices[1]!);
    expect(choices[0]).not.toBeChecked();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(2);
    const ids = [...container.querySelectorAll("[id]")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    // An error moves the focus inside its own form.
    fireEvent.click(screen.getAllByRole("button", { name: "Check the quote" })[0]!);
    expect(first).toHaveFocus();
  });

  it("checks a buyer's rights and starts the letter in the chat, with the car filled in", async () => {
    const { fetchMock } = await startCheck();
    const today = todayInUk();
    vi.spyOn(api, "POST").mockResolvedValue({
      data: {
        tier: "ShortTermRightToReject",
        isEligibleForFullRefund: true,
        lastDayToReject: today,
        lastDayOfSixMonths: today,
      },
      response: new Response(),
    } as never);
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    const rights = openWindow("Your rights");
    fireEvent.click(rights.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(rights.getByLabelText(label), { target: { value: today } });
    }
    fireEvent.click(rights.getByLabelText("Credit card"));
    fireEvent.click(rights.getByRole("button", { name: "Check your rights" }));
    await rights.findByRole("region", { name: "Your answers" });
    // Nothing that the full page says is left out.
    for (const name of [
      "The three time limits",
      "When these rules may not help",
      "Talk to a person",
      "Write to the dealer",
    ]) {
      expect(await rights.findByRole("heading", { name })).toBeInTheDocument();
    }
    fireEvent.click(rights.getByRole("button", { name: "Start the letter" }));
    expect(rights.getByLabelText("The car's number plate")).toHaveValue("YP17KRI");
    await closeWindow();
    const card = within(screen.getByRole("article", { name: "Your rights" }));
    expect(card.getByRole("heading", { name: /^If the car is faulty, today/ })).toBeInTheDocument();
    expect(card.getByText("Who to ask").closest("div")).toHaveTextContent("The dealer");
    fireEvent.click(card.getByRole("button", { name: "Write the letter" }));
    expect(card.getByRole("heading", { name: "Write to the dealer" })).toHaveFocus();
    expect(sent(fetchMock, "/stream")).toEqual([]);
  });

  it("warns about a private sale in the chat too", () => {
    mockApiFetch();
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Write a letter" }));
    fireEvent.click(
      within(lastTurn()).getByRole("button", { name: "The dealer or finance company" }),
    );
    const rights = openWindow("Your rights");
    fireEvent.click(rights.getByLabelText("A private seller"));
    fireEvent.click(rights.getByRole("button", { name: "Check your rights" }));
    expect(rights.getByRole("heading", { name: "Talk to a person" })).toBeInTheDocument();
    expect(
      rights.getByRole("heading", { name: "The dealer rules do not cover a private sale" }),
    ).toBeInTheDocument();
    expect(rights.queryByRole("heading", { name: "The three time limits" })).toBeNull();
    expect(rights.queryByRole("heading", { name: /^Write to/ })).toBeNull();
  });

  it("stops a rights check when the person leaves, and does not take the focus on return", async () => {
    mockApiFetch();
    const post = vi.spyOn(api, "POST").mockReturnValue(new Promise(() => {}) as never);
    const { rerender } = render(page("visible"));
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    openWindow("Your rights");
    const today = todayInUk();
    fireEvent.click(screen.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: today } });
    }
    fireEvent.click(screen.getByLabelText("Credit card"));
    fireEvent.click(screen.getByRole("button", { name: "Check your rights" }));
    rerender(page("hidden"));
    expect((post.mock.calls[0]![1] as unknown as RequestInit).signal!.aborted).toBe(true);
    rerender(page("visible"));
    expect(screen.queryByRole("dialog")).toBeNull();
    // The window closed with the page. The card is there, and the window says what happened.
    openWindow("Your rights");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This check stopped when you left this page.",
    );
    post.mockResolvedValue({
      data: { tier: "ShortTermRightToReject", lastDayToReject: today, lastDayOfSixMonths: today },
      response: new Response(),
    } as never);
    fireEvent.click(screen.getByRole("button", { name: "Check your rights" }));
    const question = box();
    question.focus();
    expect(await screen.findByText("You are here")).toBeInTheDocument();
    expect(question).toHaveFocus();
  });

  /** Opens the rights card and answers the questions, with today's date for both. */
  function answerRights(name = "Your rights") {
    const rights = openWindow(name);
    const today = todayInUk();
    vi.mocked(api.POST).mockResolvedValueOnce({
      data: { tier: "ShortTermRightToReject", lastDayToReject: today, lastDayOfSixMonths: today },
      response: new Response(),
    } as never);
    fireEvent.click(rights.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(rights.getByLabelText(label), { target: { value: today } });
    }
    fireEvent.click(rights.getByLabelText("Credit card"));
    fireEvent.click(rights.getByRole("button", { name: "Check your rights" }));
  }

  /** Fills in the letter, and answers its question about the car when the test says so. */
  async function writeLetter(fetchMock: ReturnType<typeof mockApiFetch>) {
    await screen.findByRole("heading", { name: "Write to the dealer" });
    const start = screen.queryByRole("button", { name: "Start the letter" });
    if (start) fireEvent.click(start);
    fireEvent.click(screen.getByLabelText("Return the car for a full refund"));
    for (const [label, value] of [
      ["What is wrong with the car?", "The brakes grind."],
      ["The car's number plate", "YP17KRI"],
      ["The dealer's name", "Sample Motors"],
      ["Your name", "Sam Sample"],
    ] as const) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    let settle: (response: Response) => void = () => {};
    let signal: AbortSignal | null | undefined;
    fetchMock.mockImplementation((_input, init) => {
      signal = init?.signal;
      return new Promise((resolve) => (settle = resolve));
    });
    const dialog = within(screen.getByRole("dialog", { name: "Your rights" }));
    fireEvent.click(dialog.getByRole("button", { name: /^Write (the letter|it again)/ }));
    await waitFor(() => expect(signal).toBeDefined());
    return {
      settle: (response: Response) => act(async () => settle(response)),
      signal: () => signal!,
    };
  }

  const statusTexts = () => screen.getAllByRole("status").map((status) => status.textContent);

  it.each([
    ["the letter is ready", () => Response.json(SAMPLE_AUDIT), "Your letter is ready."],
    [
      "the plate is refused",
      () => Response.json({ error: "Check the plate." }, { status: 400 }),
      null,
    ],
  ])("does not take the focus from the question box when %s", async (_case, response, status) => {
    const fetchMock = mockApiFetch();
    vi.spyOn(api, "POST");
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    const question = box();
    answerRights();
    const { settle } = await writeLetter(fetchMock);
    question.focus();
    await settle(response());
    expect(question).toHaveFocus();
    const plate = screen.getByLabelText("The car's number plate");
    if (status) expect(statusTexts()).toContain(status);
    else {
      const problem = document.getElementById(plate.getAttribute("aria-describedby")!)!;
      expect(statusTexts()).toContain(problem.textContent);
    }
  });

  it("stops a letter when the person starts again", async () => {
    const fetchMock = mockApiFetch();
    vi.spyOn(api, "POST");
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    answerRights();
    const { signal } = await writeLetter(fetchMock);
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(signal().aborted).toBe(true);
  });

  it("does not call an old letter ready, and says when leaving stopped it", async () => {
    const fetchMock = mockApiFetch();
    vi.spyOn(api, "POST");
    const { rerender } = render(page("visible"));
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    answerRights();
    const { settle } = await writeLetter(fetchMock);
    await settle(Response.json(SAMPLE_AUDIT));
    expect(statusTexts()).toContain("Your letter is ready.");
    await writeLetter(fetchMock);
    fireEvent.change(screen.getByLabelText("The dealer's name"), { target: { value: "Other" } });
    expect(statusTexts()).not.toContain("Your letter is ready.");
    await writeLetter(fetchMock);
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(screen.queryByRole("dialog")).toBeNull();
    // The window closed with the page. The card is there, and the window says what happened.
    fireEvent.click(
      within(screen.getByRole("article", { name: "Your rights" })).getByRole("button", {
        name: "View details",
      }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("We stopped writing the letter");
  });

  it.each([
    ["the check fails", null, "We could not check your dates just now"],
    ["the sale is too old for this law", "2015-09-30", "We can only check cars from 1 October"],
  ])("still shows free help when %s", async (_case, received, message) => {
    mockApiFetch();
    vi.spyOn(api, "POST").mockRejectedValue(new Error("offline"));
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    openWindow("Your rights");
    fireEvent.click(screen.getByLabelText("A dealer"));
    const dates = ["When did you get the car?", "When did you first notice the fault?"];
    for (const label of dates) {
      fireEvent.change(screen.getByLabelText(label), {
        target: { value: received ?? todayInUk() },
      });
    }
    fireEvent.click(screen.getByLabelText("Credit card"));
    fireEvent.click(screen.getByRole("button", { name: "Check your rights" }));
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Talk to a person" })).toBeInTheDocument();
  });

  it("opens a card that another page asked for once, however often the chat is drawn", async () => {
    mockApiFetch();
    sendToChat({ topic: "Quote" });
    const { rerender } = render(<StrictMode>{page("visible")}</StrictMode>);
    expect(await screen.findByRole("article", { name: "Garage quote" })).toBeInTheDocument();
    rerender(<StrictMode>{page("hidden")}</StrictMode>);
    rerender(<StrictMode>{page("visible")}</StrictMode>);
    await act(async () => {});
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(1);
  });

  it("moves the focus to a card that a link on another page opened", async () => {
    mockApiFetch();
    const pressed = document.body.appendChild(document.createElement("button"));
    pressed.focus();
    sendToChat({ topic: "Quote" });
    render(page("visible"));
    await screen.findByRole("article", { name: /garage quote/i });
    // The page moves the focus just after it draws the card.
    await waitFor(() => expect(screen.getAllByTestId("chat-turn").at(-1)).toHaveFocus());
    pressed.remove();
  });

  it("forgets a request when the person went somewhere else first", async () => {
    mockApiFetch();
    sendToChat({ topic: "Quote" });
    const later = Date.now() + 31_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    render(page("visible"));
    await act(async () => {});
    expect(screen.queryAllByTestId("chat-turn")).toEqual([]);
  });

  it("keeps two rights checks apart, also after both have an answer", async () => {
    mockApiFetch();
    vi.spyOn(api, "POST");
    const { container } = render(<Home />);
    // The shortcuts move to the bottom with the first card.
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    fireEvent.click(screen.getByRole("button", { name: "Your rights" }));
    const cards = ["Your rights", "Your rights 2"].map((name) =>
      screen.getByRole("article", { name }),
    );
    const second = openWindow("Your rights 2");
    fireEvent.click(second.getByRole("button", { name: "Check your rights" }));
    expect(second.getByLabelText("A dealer")).toHaveFocus();
    await closeWindow();
    for (const name of ["Your rights", "Your rights 2"]) answerRights(name);
    expect(await screen.findAllByText("You are here")).toHaveLength(2);
    for (const card of cards) {
      fireEvent.click(within(card).getAllByRole("button", { name: "Change my answers" }).at(-1)!);
      expect(within(card).getByLabelText("A dealer")).toBeChecked();
    }
    const ids = [...container.querySelectorAll("[id]")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  /** Answers the sums only when the test says so. */
  function lateSums() {
    let answer = () => {};
    const post = vi.spyOn(api, "POST").mockReturnValue(
      new Promise((resolve) => {
        answer = () =>
          resolve({
            data: {
              subtotalExVatGbp: 100,
              vatAmountGbp: 20,
              totalGbp: 120,
              vatDifferenceGbp: 0,
              totalDifferenceGbp: 0,
              result: "NoTotalGiven",
            },
            response: new Response(),
          } as never);
      }) as never,
    );
    return { answer: () => act(async () => answer()), post };
  }

  function checkQuote() {
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    openWindow("Garage quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    const button = screen.getByRole("button", { name: /^Check the quote/ });
    button.focus();
    fireEvent.click(button);
  }

  it("moves to a quote's result, but not while the person types somewhere else", async () => {
    mockApiFetch();
    const { answer } = lateSums();
    render(<Home />);
    checkQuote();
    box().focus();
    await answer();
    const inWindow = within(screen.getByRole("dialog", { name: "Garage quote" }));
    const heading = inWindow.getByRole("heading", { name: "The total should be £120.00" });
    expect(box()).toHaveFocus();
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(
      "The total should be £120.00",
    );
    fireEvent.click(screen.getByRole("button", { name: "Check the quote" }));
    screen.getByRole("button", { name: "Check the quote" }).focus();
    await answer();
    expect(heading).toBeInTheDocument();
    expect(inWindow.getByRole("heading", { name: "The total should be £120.00" })).toHaveFocus();
  });

  it("stops a quote check when the person starts again", () => {
    mockApiFetch();
    const { post } = lateSums();
    render(<Home />);
    checkQuote();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect((post.mock.calls[0]![1] as unknown as RequestInit).signal!.aborted).toBe(true);
  });

  it("says that a quote check stopped when the person left, and can check again", async () => {
    mockApiFetch();
    const { answer } = lateSums();
    const { rerender } = render(page("visible"));
    checkQuote();
    rerender(page("hidden"));
    await answer();
    rerender(page("visible"));
    expect(screen.queryByRole("dialog")).toBeNull();
    // The window closed with the page. The card is there, and the window says what happened.
    openWindow("Garage quote");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This check stopped when you left this page.",
    );
    expect(screen.getByLabelText("Price, in pounds")).toHaveValue("100");
    fireEvent.click(screen.getByRole("button", { name: "Check the quote" }));
    await answer();
    expect(
      screen.getAllByRole("heading", { name: "The total should be £120.00" })[0],
    ).toBeInTheDocument();
  });

  it("stays with a form that the person fills in when an answer arrives", async () => {
    let settle: (response: Response) => void = () => {};
    mockAnswers([() => new Promise((resolve) => (settle = resolve))]);
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Write a letter" }));
    const garage = screen.getByRole("button", { name: "The garage" });
    fireEvent.click(garage);
    say("What does an MOT check?");
    expect(garage).toBeDisabled();
    openWindow("Garage quote");
    const price = screen.getByLabelText("Price, in pounds");
    price.focus();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    try {
      settle(Response.json({ ...RUN, summary: "It passed." }));
      expect(await screen.findByText("It passed.")).toBeInTheDocument();
      // Only the field itself may come into view.
      expect(scroll.mock.contexts.filter((element) => element !== price)).toEqual([]);
      expect(price).toHaveFocus();
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  it("numbers the quotes, and each one keeps its own car", async () => {
    mockApiFetch();
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Write a letter" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose a car" }));
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    // The letter card opened before the car was known.
    fireEvent.click(screen.getByRole("button", { name: "The garage" }));
    expect(screen.getByRole("main")).toHaveTextContent("Quote card is ready");
    fireEvent.change(
      within(screen.getByRole("article", { name: "Garage quote" })).getByLabelText(
        "Number plate (optional)",
      ),
      { target: { value: "LD21VWI" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    expect(screen.getByRole("main")).toHaveTextContent("Quote card 2 is ready");
    const plates = ["Garage quote", "Garage quote 2"].map(
      (name) =>
        within(screen.getByRole("article", { name })).getByLabelText<HTMLInputElement>(
          "Number plate (optional)",
        ).value,
    );
    expect(plates).toEqual(["LD21VWI", "YP17KRI"]);
  });

  it("can be tried again in the same place after a failure", async () => {
    const fetchMock = mockAnswers([
      () => new Response(JSON.stringify({ title: "Bad Gateway", status: 502 }), { status: 502 }),
      () => Response.json({ ...RUN, summary: "It passed." }),
    ]);
    render(<Home />);
    say("Is this a good buy?");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Kerbscope could not answer just now",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(1);
    expect(sent(fetchMock, "/stream")).toHaveLength(2);
  });

  it("offers another try when the records were unavailable", async () => {
    mockAnswers([
      () =>
        Response.json({
          ...RUN,
          status: "EvidenceUnavailable",
          handoff: from("mot-history-analyst"),
          summary: "The records are not available.",
        }),
    ]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    say("Has it failed?");
    expect(await screen.findByText("The records are not available.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Try again/ })).toBeEnabled();
  });

  it("says what it looks in while it works, with and without a car", async () => {
    const never = () => new Response(new ReadableStream({}), { status: 200 });
    mockAnswers([never, never]);
    const { unmount } = render(<Home />);
    say("What does P2002 mean?");
    expect(await screen.findByTestId("chat-waiting")).toHaveTextContent(
      /^Working on your answerLooking in our guides\.$/,
    );
    unmount();

    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    say("Has it failed?");
    expect(await screen.findByTestId("chat-waiting")).toHaveTextContent(
      "Looking in this car's records and our guides.",
    );
  });

  it("shows the checked text early, and does not say that an AI is typing", async () => {
    const frame = `event: text-delta\ndata: ${JSON.stringify({ data: { delta: "Checked sentence." } })}\n\n`;
    mockAnswers([
      () =>
        new Response(
          new ReadableStream({
            start: (controller) => controller.enqueue(new TextEncoder().encode(frame)),
          }),
          { headers: { "Content-Type": "text/event-stream" } },
        ),
    ]);
    render(<Home />);
    say("Is this a good buy?");
    await waitFor(() =>
      expect(screen.getByTestId("chat-waiting")).toHaveTextContent("Checked sentence."),
    );
    const waiting = screen.getByTestId("chat-waiting");
    expect(waiting).toHaveTextContent("Answer ready");
    expect(waiting).not.toHaveTextContent(/streaming|haiku/i);
    expect(goButton()).toBeDisabled();
    expect(goButton()).toHaveAccessibleName("Checking");
  });

  it("shows a draft letter with its warning, and why Kerbscope will not send one", async () => {
    mockAnswers([
      () =>
        Response.json({
          ...RUN,
          handoff: from("advocate-letter-drafter"),
          approvalNote: "Verify dates and dealer details before sending.",
          draftLetter: "DRAFT LETTER FOR HUMAN REVIEW\nTo: Example Motors",
        }),
      () =>
        Response.json({
          ...RUN,
          status: "PolicyBlocked",
          summary: "Kerbscope never sends emails automatically.",
        }),
    ]);
    render(<Home />);
    say("Draft a rejection letter for this car");
    expect(await screen.findByText("Check this letter before you send it")).toBeInTheDocument();
    expect(screen.getByText(/DRAFT LETTER FOR HUMAN REVIEW/)).toBeInTheDocument();
    say("Send this email to the dealer");
    expect(
      await screen.findByText("Kerbscope never sends emails automatically."),
    ).toBeInTheDocument();
  });
});

describe("the conversation", () => {
  it("changes the car, and a retry still asks about the first one", async () => {
    const fetchMock = mockAnswers([() => new Response("{}", { status: 500 })]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    say("Has it failed?");
    await screen.findByRole("alert");
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/audit")
        ? Response.json({
            ...SAMPLE_AUDIT,
            vehicle: { ...SAMPLE_AUDIT.vehicle, registrationNumber: "LD21VWI" },
          })
        : respond(input, init),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change car" }));
    expect(box()).toHaveFocus();
    checkPlate("LD21 VWI");
    await screen.findByRole("article", { name: "Result for LD21VWI" });
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(2));
    expect(sent(fetchMock, "/stream")[1]).toMatchObject({ registrationNumber: "YP17KRI" });
  });

  it("starts again with nothing left from the last conversation", async () => {
    await startCheck();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(screen.queryByTestId("chat-turn")).toBeNull();
    expect(box()).toHaveValue("");
    expect(box()).toHaveAccessibleName("Ask a question, or type a number plate");
    expect(box()).toHaveFocus();
  });

  it("keeps a question whose car check stopped when the person left", async () => {
    const fetchMock = mockApiFetch();
    const { rerender } = render(page("visible"));
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      Promise.race([
        String(input).endsWith("/audit") ? new Promise<Response>(() => {}) : respond(input, init),
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("stopped"))),
        ),
      ]),
    );
    say("Has LD21 VWI failed?");
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(await screen.findByRole("alert")).toHaveTextContent("This check stopped");
    expect(screen.getByText("Then we answer: “Has LD21 VWI failed?”")).toBeInTheDocument();
  });

  it("ignores an answer that arrives after starting again", async () => {
    let answer: (response: Response) => void = () => {};
    mockAnswers([() => new Promise((resolve) => (answer = resolve))]);
    render(<Home />);
    say("Is this a good buy?");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    answer(
      Response.json({
        ...RUN,
        status: "EvidenceUnavailable",
        handoff: from("mot-history-analyst"),
      }),
    );
    await pause();
    expect(screen.queryByTestId("chat-turn")).toBeNull();
    expect(screen.queryByText(/^Then we answer/)).toBeNull();
    expect(goButton()).toBeEnabled();
  });

  it("never asks twice when someone leaves and comes back, and offers a stopped answer again", async () => {
    const fetchMock = mockAnswers([
      () => new Promise(() => {}),
      () => Response.json({ ...RUN, summary: "It passed." }),
    ]);
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((input, init) =>
      Promise.race([
        respond(input, init),
        new Promise<Response>((_resolve, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new Error("stopped"))),
        ),
      ]),
    );
    const { rerender } = render(page("visible"));
    say("Is this a good buy?");
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(await screen.findByText(/stopped when you left this page/)).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /^Try again/ }));
    expect(await screen.findByText("It passed.")).toBeInTheDocument();
    rerender(page("hidden"));
    rerender(page("visible"));
    await pause();
    expect(sent(fetchMock, "/stream")).toHaveLength(2);
  });

  it("brings the wait, then the answer, into view, and does not move on return", async () => {
    const original = Element.prototype.scrollIntoView;
    const shown: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      if (this.textContent.includes("Has it failed before?")) {
        shown.push(this.querySelector('[data-testid="chat-waiting"]') ? "wait" : "answer");
      }
    };
    try {
      mockApiFetch();
      const { rerender } = render(page("visible"));
      say("Has it failed before?");
      await waitFor(() => expect(shown).toEqual(["wait", "answer"]));
      rerender(page("hidden"));
      rerender(page("visible"));
      await pause();
      expect(shown).toEqual(["wait", "answer"]);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

describe("a question that is not about used cars", () => {
  const OFF_TOPIC =
    "We can only help with used cars. You can ask about a car's MOT, a garage quote, a finance offer, your rights or a letter.";
  const GREETING = "Enter a number plate, or ask a question about a used car.";
  const offTopic = () => Response.json({ ...RUN, status: "OffTopic", summary: OFF_TOPIC });
  const press = (name: string) => fireEvent.click(within(lastTurn()).getByRole("button", { name }));

  async function askPizza() {
    say("best pizza in Leeds");
    await screen.findByText(OFF_TOPIC, { selector: "article p" });
  }

  it("shows our reply and five buttons, with no facts or sources", async () => {
    mockAnswers([offTopic]);
    render(<Home />);
    await askPizza();
    const reply = within(lastTurn()).getByRole("article", { name: "Answer" });
    expect(
      within(reply)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([
      "Car history and MOT",
      "A garage quote",
      "Finance offer",
      "Your rights",
      "Write a letter",
    ]);
    expect(within(reply).queryByRole("heading")).toBeNull();
    expect(within(reply).queryByText("How Kerbscope worked this out")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(OFF_TOPIC);
  });

  it.each([
    ["A garage quote", "Garage quote"],
    ["Finance offer", "Finance check"],
    ["Your rights", "Your rights"],
    ["Write a letter", "Answer"],
  ])("%s opens its tool, and never sends the question again", async (button, card) => {
    const fetchMock = mockAnswers([offTopic]);
    render(<Home />);
    await askPizza();
    press(button);
    expect(within(lastTurn()).getByRole("article", { name: card })).toBeInTheDocument();
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("asks for a number plate for the car history, and then shows that car", async () => {
    const fetchMock = mockAnswers([offTopic]);
    render(<Home />);
    await askPizza();
    press("Car history and MOT");
    expect(within(lastTurn()).getByRole("article", { name: "Answer" })).toHaveTextContent(
      "Which car is it? Enter its number plate below, and we will check its records.",
    );
    expect(lastTurn()).not.toHaveTextContent("no general answer");
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it("shows the open car's result for the car history", async () => {
    const fetchMock = mockAnswers([offTopic]);
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: "Result for YP17KRI" });
    await askPizza();
    press("Car history and MOT");
    expect(
      within(lastTurn()).getByRole("article", { name: "Result for YP17KRI" }),
    ).toBeInTheDocument();
    expect(sent(fetchMock, "/audit")).toHaveLength(1);
    expect(sent(fetchMock, "/stream")).toHaveLength(1);
  });

  it.each([
    ["no car", false],
    ["an open car", true],
  ])("reads out each press on the car history, with %s", async (_, hasCar) => {
    mockAnswers([offTopic]);
    render(<Home />);
    if (hasCar) {
      checkPlate();
      await screen.findByRole("article", { name: "Result for YP17KRI" });
    }
    await askPizza();
    const reply = within(lastTurn()).getByRole("article", { name: "Answer" });
    const read = [0, 1].map(() => {
      fireEvent.click(within(reply).getByRole("button", { name: "Car history and MOT" }));
      return screen.getByRole("status").textContent;
    });
    expect(new Set(read).size).toBe(2);
  });

  it("answers a greeting with the sentence and five buttons, which ask nothing", async () => {
    const calls = mockAnswers([
      () => Response.json({ ...RUN, status: "Greeting", summary: GREETING }),
    ]);
    render(<Home />);
    say("thanks!");
    await screen.findByText(GREETING, { selector: "article p" });
    const reply = within(lastTurn()).getByRole("article", { name: "Answer" });
    expect(within(reply).getAllByRole("button")).toHaveLength(5);
    expect(reply.querySelector("[data-drawing]")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("status")).toHaveTextContent(GREETING);
    const before = calls.mock.calls.length;
    fireEvent.click(within(reply).getByRole("button", { name: "Your rights" }));
    expect(screen.getByRole("article", { name: "Your rights" })).toBeInTheDocument();
    fireEvent.click(within(reply).getByRole("button", { name: "Finance offer" }));
    expect(screen.getByRole("article", { name: "Finance check" })).toBeInTheDocument();
    expect(calls.mock.calls).toHaveLength(before);
  });
});

describe("comparing with another car", () => {
  const openForm = () =>
    fireEvent.click(screen.getByRole("button", { name: "Compare with another car" }));
  const status = () => screen.getAllByRole("status")[0]!.textContent;

  it("names a second form, so a screen reader says something new", async () => {
    await startCheck();
    openForm();
    const first = status();
    expect(first).toBe("Compare form is open, above the question box.");
    openForm();
    expect(status()).toBe("Compare form 2 is open, above the question box.");
    expect(screen.getByRole("article", { name: "Compare form" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Compare form 2" })).toBeTruthy();
  });

  it("lets no question start while the other car is on its way", async () => {
    await startCheck();
    openForm();
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise(() => {}));
    const form = within(screen.getByRole("article", { name: "Compare form" }));
    const plate = form.getByLabelText("The other car's number plate");
    fireEvent.change(plate, { target: { value: "LD21 VWI" } });
    const ask = screen.getByRole<HTMLButtonElement>("button", { name: "Ask" });
    expect(ask.disabled).toBe(false);
    fireEvent.click(form.getByRole("button", { name: "Compare" }));
    expect(ask.disabled).toBe(true);
    // A new plate stops that check, so the chat is free again.
    fireEvent.change(plate, { target: { value: "LD21" } });
    expect(ask.disabled).toBe(false);
  });

  /** Answers each plate with its own car, or 404 for a plate it does not know. */
  function answerPlates() {
    const fetchMock = mockApiFetch();
    const respond = fetchMock.getMockImplementation()!;
    const models: Record<string, string> = { YP17KRI: "FIESTA", LD21VWI: "FOCUS" };
    fetchMock.mockImplementation(async (input, init) => {
      if (!String(input).endsWith("/vehicles/audit")) return respond(input, init);
      const plate = (JSON.parse(String(init?.body)) as { registrationNumber: string })
        .registrationNumber;
      const model = models[plate];
      if (!model) return Response.json({ error: "We could not find that plate." }, { status: 404 });
      return Response.json({
        ...SAMPLE_AUDIT,
        vehicle: { ...SAMPLE_AUDIT.vehicle, registrationNumber: plate, model },
      });
    });
    return fetchMock;
  }
  const comparison = () => screen.findByRole("article", { name: "Fiesta and Focus compared" });

  it("turns the form into a card, which opens every check in a large window", async () => {
    answerPlates();
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    openForm();
    fireEvent.change(screen.getByLabelText("The other car's number plate"), {
      target: { value: "LD21 VWI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    const card = within(await comparison());
    expect(screen.queryByRole("article", { name: "Compare form" })).toBeNull();
    expect(status()).toMatch(/^Comparison of Fiesta and Focus is ready/);
    expect(card.queryByRole("heading", { name: "Ask both sellers" })).toBeNull();
    expect(card.getByRole("heading", { name: "Not checked" })).toBeTruthy();

    fireEvent.click(card.getByRole("button", { name: "View details" }));
    const details = within(screen.getByRole("dialog", { name: "Fiesta and Focus" }));
    expect(details.getByRole("heading", { name: "Ask both sellers" })).toBeTruthy();
    // The window has a step of its own. The history's length does not say so here: an earlier test can leave
    // the history behind its end, and a new step then takes the place of the ones after it.
    expect(window.history.state.kerbscopeWindow).toBeGreaterThan(0);
    fireEvent.click(details.getByRole("button", { name: /Close/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.queryByText("Ask both sellers")).toBeNull());
  });

  it("closes the details with the Back button", async () => {
    answerPlates();
    render(<Home />);
    say("YP17 KRI and LD21 VWI");
    const card = within(await comparison());
    fireEvent.click(card.getByRole("button", { name: "View details" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("article", { name: "Fiesta and Focus compared" })).toBeTruthy();
  });

  it("changes one of the two cars in a new turn", async () => {
    answerPlates();
    render(<Home />);
    say("YP17 KRI and LD21 VWI");
    fireEvent.click(within(await comparison()).getByRole("button", { name: "Change a car" }));
    const box = screen.getByLabelText("First car's number plate");
    expect(box).toHaveValue("YP17KRI");
    expect(box).toHaveFocus();
    expect(turnNames()).toEqual(["YP17 KRI and LD21 VWI", "Compare other cars"]);
  });

  it.each(["Compare two cars", "compare with another car?"])(
    "opens the form for %j, with no AI call",
    async (words) => {
      const fetchMock = answerPlates();
      render(<Home />);
      say(words);
      expect(screen.getByRole("article", { name: "Compare form" })).toBeTruthy();
      expect(sent(fetchMock, "/stream")).toHaveLength(0);
    },
  );

  it("sends a question about a model name to the assistant, not to a comparison", async () => {
    const fetchMock = answerPlates();
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    say("Is YP17 KRI an A4 TDI?");
    expect(screen.queryByRole("article", { name: "Compare form" })).toBeNull();
    await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(1));
  });

  it("asks the next question about the first of two typed cars", async () => {
    answerPlates();
    render(<Home />);
    say("YP17 KRI or LD21 VWI?");
    await comparison();
    expect(box()).toHaveAccessibleName(/^Ask about this car/);
    expect(screen.getByRole("button", { name: "Change car" })).toBeTruthy();
  });

  it("keeps the open car when it is one of the two, also when it was read again", async () => {
    answerPlates();
    render(<Home />);
    say("YP17 KRI or LD21 VWI?");
    await comparison();
    say("LD21 VWI");
    await screen.findByRole("article", { name: "Result for LD21VWI" });
    fireEvent.click(screen.getByRole("button", { name: "Change a car" }));
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    await waitFor(() =>
      expect(screen.getAllByRole("article", { name: "Fiesta and Focus compared" })).toHaveLength(2),
    );
    const strip = screen.getByRole("button", { name: "Change car" }).parentElement!.parentElement!;
    expect(strip).toHaveTextContent("LD21VWI");
  });

  it("compares two typed plates with no AI call, and opens one of the cars", async () => {
    const fetchMock = answerPlates();
    render(<Home />);
    say("Which is better, YP17 KRI or LD21 VWI?");
    const card = within(await comparison());
    expect(sent(fetchMock, "/audit")).toHaveLength(2);
    expect(sent(fetchMock, "/stream")).toHaveLength(0);
    fireEvent.click(card.getByRole("button", { name: /Focus/ }));
    expect(screen.getByRole("article", { name: "Result for LD21VWI" })).toBeTruthy();
    expect(box()).toHaveAccessibleName(/^Ask about this car/);
  });

  it("compares the car in the chat with one typed plate, and reads only the new one", async () => {
    const fetchMock = answerPlates();
    render(<Home />);
    checkPlate();
    await screen.findByRole("article", { name: /^Result for/ });
    say("compare it with ld21 vwi");
    await comparison();
    expect(sent(fetchMock, "/audit")).toHaveLength(2);
    expect(sent(fetchMock, "/stream")).toHaveLength(0);
  });

  it("keeps the good plate when the other one fails", async () => {
    answerPlates();
    render(<Home />);
    say("YP17 KRI or AB12 CDE");
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not find that plate.");
    expect(screen.getByLabelText("First car's number plate")).toHaveValue("YP17KRI");
    fireEvent.change(screen.getByLabelText("Second car's number plate"), {
      target: { value: "LD21 VWI" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    await comparison();
  });
});

describe("the pictures under the chat", () => {
  const pictures = () => screen.queryByRole("region", { name: "Follow one fault" });

  it("go when a chat starts, and come back with Start again", async () => {
    render(<Home />);
    expect(pictures()).toBeVisible();
    expect(screen.getByRole("img", { name: /^An example car/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Garage quote" }));
    expect(await screen.findByTestId("chat-turn")).toBeVisible();
    expect(pictures()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    expect(pictures()).toBeVisible();
    expect(box()).toHaveFocus();
  });
});

describe("a chat that goes on (#63)", () => {
  const answer = (specialist: string, extra: object = {}) =>
    Response.json({ ...RUN, handoff: from(specialist), ...extra });
  const history = (summary: string, factIds: string[]) =>
    answer("mot-history-analyst", { summary, factIds });
  const auditOf = (plate: string): VehicleAuditResponse => ({
    ...SAMPLE_AUDIT,
    vehicle: { ...SAMPLE_AUDIT.vehicle, registrationNumber: plate },
  });
  const openCar = async (plate: string) => {
    checkPlate(plate);
    await screen.findByRole("article", { name: `Result for ${plate}` });
  };

  /** Answers a car check with the car that was asked for. */
  function mockCars(answers: (() => Response)[]) {
    const fetchMock = mockAnswers(answers);
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      String(input).endsWith("/vehicles/audit")
        ? Response.json(auditOf(JSON.parse(String(init?.body)).registrationNumber))
        : respond(input, init),
    );
    return fetchMock;
  }

  it("sends the last questions about this car, and none from before another car", async () => {
    const fetchMock = mockCars([
      () => history("First answer.", ["mot.defects"]),
      () => history("Second answer.", ["vehicle.identity"]),
      () => history("Third answer.", []),
      () => history("Fourth answer.", []),
    ]);
    render(<Home />);
    await openCar("YP17KRI");
    say("Any faults?");
    await screen.findByText("First answer.");
    say("is that dangerous?");
    await screen.findByText("Second answer.");
    await openCar("MK15CLI");
    say("is this one taxed?");
    await screen.findByText("Third answer.");
    checkPlate("YP17KRI");
    await waitFor(() =>
      expect(screen.getAllByRole("article", { name: "Result for YP17KRI" })).toHaveLength(2),
    );
    say("is that expensive to fix?");
    await screen.findByText("Fourth answer.");

    const about = { registrationNumber: "YP17KRI" };
    const first = { question: "Any faults?", topic: "History", factIds: ["mot.defects"], ...about };
    expect(sent(fetchMock, "/stream")).toEqual([
      { message: "Any faults?", ...about },
      { message: "is that dangerous?", ...about, history: [first] },
      { message: "is this one taxed?", registrationNumber: "MK15CLI" },
      { message: "is that expensive to fix?", ...about },
    ]);
  });

  // "That" can be about any of these, so the page must not send what stands before one (#590).
  const lost = () => history("An answer.", []);
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
  const newTurn = async (act: () => void) => {
    const before = screen.queryAllByTestId("chat-turn").length;
    act();
    await waitFor(() => expect(screen.getAllByTestId("chat-turn").length).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByText("Working on your answer.")).toBeNull());
  };
  it.each<[string, (() => Response)[], () => Promise<void>]>([
    [
      "a question that needs a car",
      [() => answer("mot-history-analyst", { status: "EvidenceUnavailable" })],
      async () => {
        say("my pedal goes to the floor");
        await waitFor(() => expect(lastTurn()).toHaveTextContent("Which car is it?"));
      },
    ],
    [
      "a hello that says more",
      [() => Response.json({ ...RUN, status: "Greeting", summary: "Hello to you." })],
      async () => {
        say("hi, my pedal goes to the floor");
        await waitFor(() => expect(lastTurn()).toHaveTextContent("Hello to you."));
      },
    ],
    ["a question about finance", [], () => newTurn(() => say("Is my PCP deal any good?"))],
    ["a finance card", [], () => newTurn(() => press("Finance offer"))],
    ["a comparison", [], () => newTurn(() => say("Compare two cars"))],
    ["the credits", [], () => newTurn(() => say("Who made the pictures?"))],
    [
      "a card that asks which car",
      [],
      () => newTurn(() => say("Does it have any safety recalls?")),
    ],
    ["the card of a car", [], () => openCar("YP17KRI")],
    [
      "a tour that the person closed",
      [],
      async () => {
        await newTurn(() => say("Show me around"));
        press(/^Close/);
      },
    ],
    [
      "a car whose check failed, with its question",
      [],
      async () => {
        say("my pedal goes to the floor on AB12 CDE");
        await screen.findByText(/Then we answer/);
      },
    ],
  ])("sends nothing from before %s", async (_, replies, between) => {
    const fetchMock = mockCars([() => history("About the discs.", []), ...replies, lost]);
    const respond = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (input, init) =>
      String(init?.body).includes('"AB12CDE"')
        ? new Response("", { status: 503 })
        : respond(input, init),
    );
    render(<Home />);
    say("how worn can brake discs get");
    await screen.findByText("About the discs.");
    await between();
    // A card can have a box for a number plate of its own.
    fireEvent.change(screen.getByRole("textbox", { name: /^Ask (?:a question|about this car)/ }), {
      target: { value: "is that dangerous?" },
    });
    fireEvent.click(goButton());
    await waitFor(() =>
      expect(sent(fetchMock, "/stream").at(-1)!.message).toBe("is that dangerous?"),
    );
    expect(sent(fetchMock, "/stream").at(-1)).not.toHaveProperty("history");
  });

  it.each([
    ["an error", () => new Response("", { status: 503 })],
    ["a refusal", () => answer("mot-history-analyst", { status: "PolicyBlocked" })],
    ["no topic", () => Response.json({ ...RUN, status: "TopicNeeded" })],
    ["an off-topic reply", () => Response.json({ ...RUN, status: "OffTopic" })],
    ["the daily limit", () => Response.json({ ...RUN, status: "LimitReached" })],
    ["no source", () => answer("consumer-rights-specialist", { status: "EvidenceUnavailable" })],
  ])(
    "still sends a question that got %s, so the server knows that it came between",
    async (_, reply) => {
      const fetchMock = mockCars([() => history("About the discs.", []), reply, lost]);
      render(<Home />);
      say("how worn can brake discs get");
      await screen.findByText("About the discs.");
      say("my pedal goes to the floor");
      await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(2));
      await waitFor(() => expect(box()).toBeEnabled());
      await pause();
      say("is that dangerous?");
      await waitFor(() => expect(sent(fetchMock, "/stream")).toHaveLength(3));
      expect(
        (sent(fetchMock, "/stream")[2]!.history as { question: string }[]).map((q) => q.question),
      ).toEqual(["how worn can brake discs get", "my pedal goes to the floor"]);
    },
  );

  it("knows a fault that the person pressed, and a card that took an answer's place", async () => {
    const fetchMock = mockCars([
      () => answer("mechanic-quote-auditor", { verificationReasonCode: "missing-quote-items" }),
      () => history("An answer.", []),
    ]);
    render(<Home />);
    await openCar("YP17KRI");
    fireEvent.click(screen.getAllByRole("button", { name: /^What does this mean\?/ })[0]!);
    say("is that expensive to fix?");
    await screen.findByRole("article", { name: "Garage quote" });
    say("and is it dangerous?");
    await screen.findByText("An answer.");

    const [, last] = sent(fetchMock, "/stream");
    expect(last!.history).toEqual([
      {
        question: expect.stringMatching(/^What does this mean\? ./),
        topic: "History",
        factIds: ["mot.defects"],
        registrationNumber: "YP17KRI",
      },
      { question: "is that expensive to fix?", topic: "Quote", registrationNumber: "YP17KRI" },
    ]);
  });

  it("keeps which question an answer went on from, also when a card took its place", async () => {
    const goesOn = (goesOnFrom: number | null, extra: object = {}) =>
      answer("mot-history-analyst", { factIds: [], goesOnFrom, ...extra });
    const fetchMock = mockCars([
      () => goesOn(null, { summary: "About the code." }),
      () => goesOn(null, { summary: "About the car." }),
      () =>
        answer("mechanic-quote-auditor", {
          verificationReasonCode: "missing-quote-items",
          goesOnFrom: 1,
        }),
      () => goesOn(2, { summary: "About the car again." }),
      () => goesOn(null, { summary: "The last answer." }),
    ]);
    render(<Home />);
    await openCar("YP17KRI");
    say("What does P0420 mean?");
    await screen.findByText("About the code.");
    say("is this any good?");
    await screen.findByText("About the car.");
    say("is that code expensive to fix?");
    await screen.findByRole("article", { name: "Garage quote" });
    say("why?");
    await screen.findByText("About the car again.");
    say("is that bad?");
    await screen.findByText("The last answer.");

    const marks = sent(fetchMock, "/stream").map(({ history }) =>
      (history as { goesOnFrom?: number }[] | undefined)?.map(({ goesOnFrom }) => goesOnFrom),
    );
    expect(marks).toEqual([
      undefined,
      [undefined],
      [undefined, undefined],
      [undefined, undefined, 1],
      // The code's question is no longer sent. "Why?" went on from the one about the car, which now is the first.
      [undefined, undefined, 1],
    ]);
  });

  it("sends none with a topic that the person pressed, or after a new start", async () => {
    const fetchMock = mockCars([
      () => history("First answer.", []),
      () => Response.json({ ...RUN, status: "TopicNeeded" }),
      () => history("Pressed answer.", []),
      () => history("New answer.", []),
    ]);
    render(<Home />);
    await openCar("YP17KRI");
    say("Any faults?");
    await screen.findByText("First answer.");
    say("what about that?");
    fireEvent.click(await screen.findByRole("button", { name: "Car history and MOT" }));
    await screen.findByText("Pressed answer.");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    say("Is a worn disc a fail?");
    await screen.findByText("New answer.");

    const calls = sent(fetchMock, "/stream");
    expect(calls[1]).toHaveProperty("history");
    expect(calls[2]).toEqual({
      message: "what about that?",
      registrationNumber: "YP17KRI",
      topic: "History",
    });
    expect(calls[3]).toEqual({ message: "Is a worn disc a fail?" });
  });

  it("asks a failed question again with only what came before it", async () => {
    const fetchMock = mockCars([
      () => history("First answer.", []),
      () => new Response("", { status: 503 }),
      () => history("Second answer.", []),
    ]);
    render(<Home />);
    await openCar("YP17KRI");
    say("Any faults?");
    await screen.findByText("First answer.");
    say("is that bad?");
    fireEvent.click(await screen.findByRole("button", { name: /^Try again/ }));
    await screen.findByText("Second answer.");

    const [, failed, again] = sent(fetchMock, "/stream");
    expect(again).toEqual(failed);
    expect(again!.history).toHaveLength(1);
  });

  it("keeps the questions out of the browser's storage and the address", async () => {
    mockCars([() => history("First answer.", [])]);
    render(<Home />);
    await openCar("YP17KRI");
    say("zzmine is it ok?");
    await screen.findByText("First answer.");
    const kept = JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]);
    expect(kept).not.toContain("zzmine");
  });
});
