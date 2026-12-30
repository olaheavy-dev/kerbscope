import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { HINTS, TOUR_STEPS } from "@/lib/help/tour";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { finishSteps } from "@/testing/finishSteps";

// The tour and the hints on the whole home page (#407). Every request that the page sends is counted.

const car = (registrationNumber: string) =>
  ({
    vehicle: {
      registrationNumber,
      make: "FORD",
      model: "FIESTA",
      yearOfManufacture: 2017,
      fuelType: "PETROL",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
    },
    motHistory: [],
    motHistoryRead: true,
    verification: {
      averageAnnualMiles: 6000,
      ulezStatus: "Compliant",
      clockingDetected: false,
      clockingFlags: [],
    },
    provenance: { vehicleSource: "live-production", motSource: "live" },
  }) as unknown as VehicleAuditResponse;

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));
const fetchMock = vi.fn<typeof fetch>();
/** The made-up cars that this copy of the site offers. The live site has none. */
const samples = vi.hoisted(() => vi.fn(async (): Promise<string[]> => []));
vi.mock("@/lib/vehicles/auditClient", async (original) => ({
  ...(await original<typeof import("@/lib/vehicles/auditClient")>()),
  fetchSamplePlates: samples,
}));
const requests = () =>
  fetchMock.mock.calls.map(
    ([input]) => new URL(input instanceof Request ? input.url : String(input), "http://x").pathname,
  );

// The first load of the page is slow on a busy computer, so no test's own time limit pays for it.
beforeAll(async () => {
  await import("./page");
}, 60_000);
beforeEach(async () => {
  await finishSteps();
  // A page that was loaded again: the hints start from nothing.
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  samples.mockResolvedValue([]);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith("/stream")) return new Response("{}", { status: 503 });
    if (!url.endsWith("/audit")) return Response.json({ plates: [] });
    const { registrationNumber } = JSON.parse(String(init?.body)) as { registrationNumber: string };
    return Response.json(car(registrationNumber));
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

async function open() {
  const { default: Home } = await import("./page");
  const view = render(
    <StrictMode>
      <Home />
    </StrictMode>,
  );
  await act(async () => {});
  return view;
}

const box = () => screen.getByRole("textbox", { name: /number plate$/ });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const tour = () => screen.getByRole("article", { name: "Show me around" });
const inTour = (name: string | RegExp) => within(tour()).getByRole("button", { name });
const step = () => within(tour()).getByRole("heading").textContent;
const turns = () =>
  screen.queryAllByTestId("chat-turn").map((turn) => turn.getAttribute("aria-label"));
function say(text: string) {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.submit(box().closest("form")!);
}
/** Every car check waits until `answer` runs. */
function holdChecks() {
  let answer = () => {};
  const wait = new Promise<void>((resolve) => (answer = resolve));
  const respond = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input).endsWith("/audit")) await wait;
    return respond(input, init);
  });
  return () => answer();
}
async function check(plate = "YP17 KRI") {
  say(plate);
  return screen.findByRole("article", { name: `Result for ${plate.replace(" ", "")}` });
}
function goTo(id: string) {
  const at = TOUR_STEPS.findIndex((each) => each.id === id);
  for (let step = 0; step < at; step++) fireEvent.click(inTour("Next"));
  expect(step()).toBe(TOUR_STEPS[at]!.title);
}

describe("how the tour starts and ends", () => {
  it("never starts by itself, on the first visit or after a car check", async () => {
    await open();
    expect(screen.queryByRole("article", { name: "Show me around" })).toBeNull();
    expect(turns()).toEqual([]);
    await check();
    press("Garage quote");
    press("Start again");
    expect(screen.queryByRole("article", { name: "Show me around" })).toBeNull();
  });

  it("opens from the button on the empty home page, which is nowhere else", async () => {
    await open();
    press("Show me around");
    expect(step()).toBe("Check a car");
    expect(screen.queryByRole("button", { name: "Show me around" })).toBeNull();
    expect(screen.getByTestId("chat-turn")).toHaveFocus();
  });

  it.each(["show me around", "what can you do?", "What can this do", "Give me a tour"])(
    "opens for %j with no request of any kind",
    async (text) => {
      await open();
      const before = requests();
      box().focus();
      say(text);
      expect(step()).toBe("Check a car");
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
      expect(requests()).toEqual(before);
      expect(turns()).toEqual([text]);
      expect(box()).toHaveValue("");
      // The phone's keyboard goes away, and the next Tab is in the tour.
      expect(screen.getByTestId("chat-turn")).toHaveFocus();
    },
  );

  it("sends a real question about a car to the assistant", async () => {
    await open();
    say("What can you do about a worn brake disc?");
    await waitFor(() => expect(requests()).toContain("/api/v1/assistant/stream"));
    expect(screen.queryByRole("article", { name: "Show me around" })).toBeNull();
  });

  it("goes back to the start after Close, with the focus on its button and the words in the box", async () => {
    await open();
    press("Show me around");
    fireEvent.change(box(), { target: { value: "Is it" } });
    press("Close the tour");
    expect(turns()).toEqual([]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "What do you need help with?",
    );
    expect(screen.getByRole("button", { name: "Show me around" })).toHaveFocus();
    expect(box()).toHaveValue("Is it");
  });

  it("asks for no number plate later, when the tour closed while it was asking", async () => {
    await open();
    press("Show me around");
    fireEvent.click(inTour("Enter a number plate"));
    expect(screen.getByText("Enter the number plate in the box below.")).toBeInTheDocument();
    press("Close the tour");
    press("Garage quote");
    expect(screen.queryByText("Enter the number plate in the box below.")).toBeNull();
  });

  it("leaves the other cards after Close, and goes on from the one beside it", async () => {
    await open();
    press("Show me around");
    press("Garage quote");
    press("Your rights");
    press("Close the tour");
    expect(turns()).toEqual(["My garage gave me a quote", "I bought a car and it has a fault"]);
    expect(screen.getAllByTestId("chat-turn")[0]).toHaveFocus();
    say("show me around");
    press("Close the tour");
    expect(screen.getAllByTestId("chat-turn")).toHaveLength(2);
    expect(screen.getAllByTestId("chat-turn")[1]).toHaveFocus();
  });

  it("is in the chat once: a second one starts at the first step, at the end", async () => {
    await open();
    press("Show me around");
    goTo("quote");
    press("Garage quote");
    say("Show me around");
    expect(turns()).toEqual(["My garage gave me a quote", "Show me around"]);
    expect(step()).toBe("Check a car");
  });

  it("clears an old problem with a number plate", async () => {
    await open();
    press("Go");
    expect(screen.getByRole("alert")).toBeInTheDocument();
    press("Show me around");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(box()).not.toBeInvalid();
  });

  it("keeps a question that waits for a number plate", async () => {
    await open();
    say("Does this car have any safety recalls?");
    say("show me around");
    expect(step()).toBe("Check a car");
    await check();
    expect(turns()).toEqual([
      "Does this car have any safety recalls?",
      "show me around",
      "Check YP17KRI",
      "Does this car have any safety recalls?",
    ]);
  });
});

describe("the steps", () => {
  it("shows one step at a time, with its number and one sentence, and stops at each end", async () => {
    await open();
    press("Show me around");
    expect(inTour("Back")).toBeDisabled();
    for (const [index, { title, text }] of TOUR_STEPS.entries()) {
      expect(step()).toBe(title);
      expect(within(tour()).getByText(`Step ${index + 1} of 5`)).toBeInTheDocument();
      expect(within(tour()).getByText(text).closest("[aria-hidden]")).toHaveAttribute(
        "aria-hidden",
        "false",
      );
      if (index < TOUR_STEPS.length - 1) fireEvent.click(inTour("Next"));
    }
    expect(inTour("Next")).toBeDisabled();
    fireEvent.click(inTour("Back"));
    expect(step()).toBe("Know your rights");
  });

  it("keeps the focus on Next, and moves it to the words when Next goes", async () => {
    await open();
    press("Show me around");
    for (const left of [3, 2, 1, 0]) {
      inTour("Next").focus();
      fireEvent.click(inTour("Next"));
      if (left > 0) expect(inTour("Next")).toHaveFocus();
    }
    expect(document.activeElement).toContainElement(within(tour()).getByRole("heading"));
  });

  it("tells a screen reader each new step", async () => {
    await open();
    press("Show me around");
    expect(screen.getByText("Show me around is open, above the question box.")).toHaveRole(
      "status",
    );
    fireEvent.click(inTour("Next"));
    expect(within(tour()).getByRole("status")).toHaveTextContent(
      "Step 2 of 5. See what we found. Our answer comes first",
    );
  });

  it.each(["check", "card"])(
    "step %j puts a person with no car in the number plate box",
    async (id) => {
      await open();
      press("Show me around");
      goTo(id);
      const before = requests();
      fireEvent.click(inTour("Enter a number plate"));
      expect(box()).toHaveFocus();
      expect(box().closest("[data-look]")).toHaveAttribute("data-look", "plate");
      expect(requests()).toEqual(before);
      await check();
      expect(step()).toBe(TOUR_STEPS.find((each) => each.id === id)!.title);
    },
  );

  it("step 5 opens the comparison, in the box for the first car", async () => {
    await open();
    press("Show me around");
    goTo("compare");
    fireEvent.click(inTour("Open the comparison"));
    expect(turns()).toEqual(["Show me around", "Compare two cars"]);
    expect(screen.getByLabelText("First car's number plate")).toHaveFocus();
  });

  it.each([
    ["quote", "Open the quote check", "Garage quote", "Type in the quote"],
    ["rights", "Open the rights check", "Your rights", "Answer four questions"],
  ])("step %j opens the real card, and the focus goes there", async (id, name, card, main) => {
    await open();
    press("Show me around");
    goTo(id);
    inTour(name).focus();
    fireEvent.click(inTour(name));
    const opened = screen.getByRole("article", { name: card });
    expect(within(opened).getByRole("button", { name: main })).toBeInTheDocument();
    expect(screen.getAllByTestId("chat-turn")[1]).toHaveFocus();
    expect(step()).toBe(TOUR_STEPS.find((each) => each.id === id)!.title);
  });

  it("stays at its step when a car check starts, and its buttons then know the car", async () => {
    await open();
    press("Show me around");
    goTo("card");
    await check();
    expect(turns()).toEqual(["Show me around", "Check YP17KRI"]);
    expect(step()).toBe("See what we found");
    fireEvent.click(inTour("Open this car's card"));
    expect(screen.getAllByRole("article", { name: "Result for YP17KRI" })).toHaveLength(2);
    fireEvent.click(inTour("Back"));
    fireEvent.click(inTour("Check another car"));
    expect(box()).toHaveFocus();
    goTo("compare");
    fireEvent.click(inTour("Open the comparison"));
    expect(screen.getByLabelText("The other car's number plate")).toHaveFocus();
  });

  it("can be read and closed during a check, but opens nothing until it ends", async () => {
    const answer = holdChecks();
    await open();
    press("Show me around");
    say("YP17 KRI");
    expect(inTour("Enter a number plate")).toBeDisabled();
    fireEvent.click(inTour("Next"));
    expect(step()).toBe("See what we found");
    press("Close the tour");
    expect(screen.getByText("Checking this car's records")).toBeInTheDocument();
    answer();
    expect(await screen.findByRole("article", { name: "Result for YP17KRI" })).toBeInTheDocument();
  });
});

describe("Close, in the middle of a car check", () => {
  async function closeWhileChecking() {
    const answer = holdChecks();
    await open();
    press("Show me around");
    // A person is in the box when they press Enter.
    box().focus();
    say("YP17 KRI");
    inTour("Close the tour").focus();
    press("Close the tour");
    return async () => {
      answer();
      await screen.findByRole("article", { name: "Result for YP17KRI" });
      // The result is on the page before the page has moved, or left, the focus (#531).
      await act(async () => {});
    };
  }

  it("puts the focus on the wait, and then on the result", async () => {
    const finish = await closeWhileChecking();
    expect(screen.getByRole("button", { name: "Show me around" })).toBeDisabled();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toHaveTextContent("Checking this car's records");
    await finish();
    await waitFor(() => expect(screen.getByTestId("chat-turn")).toHaveFocus());
  });

  it("leaves a person who types in the box there, with their words, when the result arrives", async () => {
    const finish = await closeWhileChecking();
    box().focus();
    fireEvent.change(box(), { target: { value: "Is it cheap to run" } });
    await finish();
    expect(box()).toHaveFocus();
    expect(box()).toHaveValue("Is it cheap to run");
  });

  it("leaves a person in the box who went into it and has not typed yet", async () => {
    const finish = await closeWhileChecking();
    expect(box()).toHaveValue("YP17 KRI");
    box().focus();
    await finish();
    expect(box()).toHaveFocus();
  });
});

describe("what a screen reader hears after Close", () => {
  const said = () => screen.getAllByRole("status").map((status) => status.textContent);

  it("says that the tour closed, and not again what the older card said", async () => {
    await open();
    press("Garage quote");
    say("show me around");
    press("Close the tour");
    expect(said()).toContain("Tour closed.");
    expect(said().join()).not.toContain("Quote card");
    press("Your rights");
    expect(said()).not.toContain("Tour closed.");
    press("Start again");
    expect(said()).not.toContain("Tour closed.");
  });

  it("says it on the empty home page, and then the next check", async () => {
    await open();
    press("Show me around");
    press("Close the tour");
    expect(said()).toContain("Tour closed.");
    fetchMock.mockImplementation(async () => new Response("{}", { status: 500 }));
    say("YP17 KRI");
    expect(said()).toContain("Checking the records for YP17KRI...");
    await screen.findByRole("alert");
    expect(said()).not.toContain("Tour closed.");
  });
});

describe("a copy of the site for testing, which has made-up cars", () => {
  beforeEach(() => samples.mockResolvedValue(["YP17KRI", "LD21VWI"]));

  it.each(TOUR_STEPS.map(({ id }) => id))(
    "step %j names none of them, types none and checks none",
    async (id) => {
      await open();
      // The offer is there for the testers, so this test can fail.
      expect(screen.getByRole("button", { name: /YP17 ?KRI/ })).toBeInTheDocument();
      press("Show me around");
      goTo(id);
      const { open: name } = TOUR_STEPS.find((each) => each.id === id)!;
      const before = requests();
      fireEvent.click(inTour(name));
      await act(async () => {});
      expect(tour()).not.toHaveTextContent(/made.up|YP17|LD21/i);
      expect(screen.getByRole("textbox", { name: /type a number plate$/ })).toHaveValue("");
      const first = screen.queryByLabelText("First car's number plate");
      if (id === "compare") expect(first).toHaveValue("");
      expect(requests()).toEqual(before);
      expect(turns().join()).not.toMatch(/YP17|LD21/);
    },
  );
});

it("has the picture of a number plate on every button that asks for one", async () => {
  await open();
  press("Show me around");
  const icon = (name: string) => inTour(name).querySelector("svg")!.innerHTML;
  const plate = icon("Enter a number plate");
  fireEvent.click(inTour("Next"));
  expect(icon("Enter a number plate")).toBe(plate);
  await check();
  expect(icon("Open this car's card")).not.toBe(plate);
});

describe("the hints", () => {
  const hint = (kind: keyof typeof HINTS) => screen.queryByText(HINTS[kind]);

  it("shows on the first card of a kind only, also after Start again", async () => {
    await open();
    await check();
    expect(hint("car")).toBeInTheDocument();
    await check("AB12 CDE");
    expect(screen.getAllByText(HINTS.car)).toHaveLength(1);
    press("Garage quote");
    expect(hint("quote")).toBeInTheDocument();
    press("Your rights");
    expect(hint("rights")).toBeInTheDocument();
    press("Start again");
    await check();
    press("Garage quote");
    press("Your rights");
    for (const kind of ["car", "quote", "rights"] as const) expect(hint(kind)).toBeNull();
  });

  it("shows on the first comparison", async () => {
    await open();
    say("Compare YP17 KRI and AB12 CDE");
    expect(await screen.findByText(HINTS.compared)).toBeInTheDocument();
  });

  it("goes when a person hides it, and the keyboard goes on from its place", async () => {
    await open();
    press("Garage quote");
    press("Hide this hint");
    expect(hint("quote")).toBeNull();
    expect(screen.getByText("Hint hidden")).toHaveFocus();
    press("Garage quote");
    expect(hint("quote")).toBeNull();
  });

  it("comes back when the page is loaded again", async () => {
    const { unmount } = await open();
    press("Garage quote");
    press("Hide this hint");
    unmount();
    vi.resetModules();
    await open();
    press("Garage quote");
    expect(hint("quote")).toBeInTheDocument();
  });

  it("stores nothing on the device, and neither does the tour", async () => {
    const write = vi.spyOn(Storage.prototype, "setItem");
    const cookie = vi.spyOn(document, "cookie", "set");
    const seen = () => [
      JSON.stringify(localStorage),
      JSON.stringify(sessionStorage),
      document.cookie,
    ];
    const before = seen();
    await open();
    press("Show me around");
    goTo("rights");
    fireEvent.click(inTour("Open the rights check"));
    press("Hide this hint");
    await check();
    press("Hide this hint");
    press("Close the tour");
    expect(seen()).toEqual(before);
    expect(write).not.toHaveBeenCalled();
    expect(cookie).not.toHaveBeenCalled();
    write.mockRestore();
    cookie.mockRestore();
  });
});

it("says each thing in one sentence of its own, with no dash and no promise that we do not keep", () => {
  const words = [
    ...TOUR_STEPS.flatMap(({ title, text }) => [title, text]),
    ...Object.values(HINTS),
  ];
  expect(new Set(words).size).toBe(words.length);
  for (const { text } of TOUR_STEPS) expect(text).toMatch(/^[A-Z][^.!?]+\.$/);
  for (const text of words) {
    expect(text.length).toBeLessThanOrEqual(90);
    expect(text).not.toMatch(/[–—]| - |finance|theft|stolen|write-off|valuation|guarantee|AI\b/i);
  }
});
