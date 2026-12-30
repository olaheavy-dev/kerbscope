import { Activity } from "react";

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import type { api } from "@/lib/api/browser";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { buyerAnswer } from "@/lib/vehicles/buyerAnswer";
import { pressAsSoonAsShown } from "@/testing/pressAsSoonAsShown";

import { QuoteTool } from "./QuoteTool";

const post = vi.hoisted(() => vi.fn<typeof api.POST>());
vi.mock("@/lib/api/browser", async () => {
  const { api: client } = await import("@/lib/api/browserForTests");
  return {
    api: {
      ...client,
      POST: (...args: Parameters<typeof api.POST>) =>
        args[0] === "/v1/verifiers/quote-check" ? post(...args) : client.POST(...args),
    },
  };
});

const REPORT = {
  subtotalExVatGbp: 321,
  vatAmountGbp: 64.2,
  totalGbp: 385.2,
  vatDifferenceGbp: null,
  totalDifferenceGbp: 0,
  result: "Matches",
};

function answer(report: Partial<Record<keyof typeof REPORT, unknown>> = {}) {
  post.mockResolvedValue({
    data: { ...REPORT, ...report },
    response: new Response(null, { status: 200 }),
  } as never);
}

const type = (label: string, value: string, index = 0) =>
  fireEvent.change(screen.getAllByLabelText(label)[index]!, { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const PRICE = "Price, in pounds";
const TOTAL = "Total on the quote, in pounds (optional)";
const VAT = "VAT on the quote, in pounds (optional)";

beforeEach(() => {
  vi.restoreAllMocks();
  post.mockReset();
  answer();
});

it("says when the sums add up, and sends only what was typed", async () => {
  render(<QuoteTool />);
  type("What is it for? (optional)", "Front brake pads");
  type(PRICE, "£321");
  type(TOTAL, "385.20");
  press("Check the quote");

  const heading = await screen.findByRole("heading", { name: "The total is correct" });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(post).toHaveBeenCalledWith(
    "/v1/verifiers/quote-check",
    expect.objectContaining({
      body: {
        lines: [{ description: "Front brake pads", amountGbp: 321, noVat: false }],
        vatMode: "Added",
        statedVatGbp: null,
        statedTotalGbp: 385.2,
      },
    }),
  );
});

it("leads with the difference, and gives a question to ask", async () => {
  answer({ totalDifferenceGbp: 94.8, result: "WrongTotal" });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(TOTAL, "480");
  press("Check the quote");

  expect(
    await screen.findByRole("heading", { name: "The total is £94.80 more than it should be" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "I make the total £385.20, but the quote says £480.00. Can you explain the difference?",
    ),
  ).toBeInTheDocument();
});

it("says when the total is less than it should be", async () => {
  answer({ totalDifferenceGbp: -85.2, result: "WrongTotal" });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(TOTAL, "300");
  press("Check the quote");

  expect(
    await screen.findByRole("heading", { name: "The total is £85.20 less than it should be" }),
  ).toBeInTheDocument();
});

it("names a wrong VAT amount, and says that the total is wrong too", async () => {
  answer({ vatDifferenceGbp: 10, totalDifferenceGbp: 10, result: "WrongVat" });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(VAT, "74.20");
  type(TOTAL, "395.20");
  press("Check the quote");

  expect(
    await screen.findByRole("heading", { name: "The VAT is £10.00 more than it should be" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/The total is £10.00 more than it should be too/)).toBeInTheDocument();
  expect(
    screen.getByText(
      "I make the VAT £64.20, but the quote says £74.20. Can you explain the difference?",
    ),
  ).toBeInTheDocument();
});

it("calls a small difference rounding", async () => {
  answer({ totalDifferenceGbp: -0.01 });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(TOTAL, "385.19");
  press("Check the quote");

  await screen.findByRole("heading", { name: "The total is correct" });
  expect(screen.getByText(/a difference this small is normal/i)).toBeInTheDocument();
});

it("says what the total should be when none was typed", async () => {
  answer({ totalDifferenceGbp: null, result: "NoTotalGiven" });
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");

  expect(
    await screen.findByRole("heading", { name: "The total should be £385.20" }),
  ).toBeInTheDocument();
});

it("asks for no VAT when there is none", async () => {
  render(<QuoteTool />);
  fireEvent.click(screen.getByLabelText("No VAT on this line, such as an MOT fee"));
  type(VAT, "20");
  fireEvent.click(screen.getByLabelText("There is no VAT"));
  expect(screen.queryByLabelText(VAT)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("No VAT on this line, such as an MOT fee")).toBeNull();
  type(PRICE, "50");
  press("Check the quote");

  await waitFor(() => expect(post).toHaveBeenCalled());
  expect(post.mock.calls[0]?.[1]).toMatchObject({ body: { vatMode: "None", statedVatGbp: null } });
  await screen.findByRole("table");
  expect(screen.queryByRole("rowheader", { name: "VAT at 20%" })).not.toBeInTheDocument();
});

it("adds, changes and removes lines, and drops an old result", async () => {
  render(<QuoteTool />);
  type(PRICE, "100");
  press("Add a line");
  expect(screen.getAllByLabelText("What is it for? (optional)")[1]).toHaveFocus();
  type(PRICE, "20", 1);
  press("Add a discount");
  type("Discount, in pounds", "10");
  press("Check the quote");
  await screen.findByRole("heading", { name: "The total is correct" });
  expect(post.mock.calls[0]?.[1]).toMatchObject({
    body: { lines: [{ amountGbp: 100 }, { amountGbp: 20 }, { amountGbp: -10 }] },
  });

  type(PRICE, "30", 1);
  // The old answer stays, and the page says that it is old.
  expect(screen.getByRole("heading", { name: "The total is correct" })).toBeInTheDocument();
  expect(screen.getByText("You changed the quote")).toBeInTheDocument();

  press("Remove line 2");
  expect(screen.getAllByLabelText(PRICE)).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Add a line" })).toHaveFocus();
  press("Remove line 2");
  expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
});

it("goes to a new line that is added as soon as the answer appears", async () => {
  render(<QuoteTool />);
  const pressed = pressAsSoonAsShown("Add a line", () =>
    screen.queryByRole("heading", { name: "The total is correct" }),
  );
  type(PRICE, "321");
  press("Check the quote");
  await waitFor(() => expect(pressed()).toBe(1));
  await waitFor(() =>
    expect(screen.getAllByLabelText("What is it for? (optional)")[1]).toHaveFocus(),
  );
});

it("goes to the message when it is written as soon as the answer appears", async () => {
  answer({ totalDifferenceGbp: 94.8, result: "WrongTotal" });
  render(<QuoteTool />);
  const pressed = pressAsSoonAsShown("Write the message");
  type(PRICE, "321");
  type(TOTAL, "480");
  press("Check the quote");
  await waitFor(() => expect(pressed()).toBe(1));
  await waitFor(() => expect(screen.getByLabelText("Your message")).toHaveFocus());
});

it("says what is wrong with each field, and goes to the first one", () => {
  render(<QuoteTool />);
  press("Add a line");
  type(PRICE, "45.555", 1);
  type(TOTAL, "-5");
  press("Check the quote");

  const [first, second] = screen.getAllByLabelText(PRICE);
  expect(first).toHaveFocus();
  expect(first).toBeInvalid();
  expect(first).toHaveAccessibleDescription(/Enter the price\./);
  expect(second).toHaveAccessibleDescription(/Use pounds and pence, such as 45.50/);
  expect(screen.getByLabelText(TOTAL)).toHaveAccessibleDescription(/cannot be less than zero/);
  expect(post).not.toHaveBeenCalled();

  type(PRICE, "45", 0);
  expect(first).toBeValid();
});

it.each([
  ["100000.01", "The most we can check is £100,000."],
  ["1,50", "Use pounds and pence, such as 45.50."],
])("refuses a price of %s", (price, problem) => {
  render(<QuoteTool />);
  type(PRICE, price);
  press("Check the quote");
  expect(screen.getByLabelText(PRICE)).toHaveAccessibleDescription(new RegExp(problem));
});

it("keeps the figures when the check fails, and can try again", async () => {
  post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We could not check the quote just now. Your figures are still here.",
  );
  expect(screen.getByLabelText(PRICE)).toHaveValue("321");
  press("Check the quote");
  await screen.findByRole("heading", { name: "The total is correct" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("shows the reason when the figures are refused", async () => {
  post.mockResolvedValueOnce({
    error: { error: "The discounts are more than the prices." },
    response: new Response(null, { status: 400 }),
  } as never);
  render(<QuoteTool />);
  type(PRICE, "-5");
  press("Check the quote");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The discounts are more than the prices.",
  );
});

it("ignores an answer to figures that have changed since", async () => {
  let finish: (answer: unknown) => void = () => {};
  post.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)) as never);
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");
  type(PRICE, "400");
  finish({ data: REPORT, response: new Response(null, { status: 200 }) });

  await act(() => new Promise((resolve) => setTimeout(resolve)));
  expect(screen.queryByRole("heading", { name: "The total is correct" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Check the quote" })).toBeEnabled();
});

it("says what it cannot tell, and links to the official VAT pages", () => {
  render(<QuoteTool />);
  const help = screen.getByText("VAT on a garage quote").closest("details")!;
  expect(within(help).getByRole("link", { name: /Check a VAT number/ })).toHaveAttribute(
    "href",
    "https://www.gov.uk/check-uk-vat-number",
  );
});

it("asks about the VAT choice when the lines alone make the total", async () => {
  answer({ totalDifferenceGbp: -64.2, result: "WrongTotal" });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(TOTAL, "321");
  press("Check the quote");

  expect(
    await screen.findByRole("heading", { name: "Check how the quote shows VAT" }),
  ).toBeInTheDocument();
  expect(screen.queryByText("What to ask the garage")).not.toBeInTheDocument();
});

it.each([
  { stated: "", mentions: true },
  { stated: "64.20", mentions: false },
])("says a few pence may be rounding only when it can be: VAT $stated", async (example) => {
  answer({ totalDifferenceGbp: 0.05, result: "WrongTotal" });
  render(<QuoteTool />);
  type(PRICE, "321");
  type(VAT, example.stated);
  type(TOTAL, "385.25");
  press("Check the quote");

  await screen.findByRole("heading", { name: "The total is £0.05 more than it should be" });
  expect(screen.queryAllByText(/this may only be rounding/)).toHaveLength(example.mentions ? 1 : 0);
});

it("does not move the focus again when a person comes back to the page", async () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <QuoteTool />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  type(PRICE, "321");
  press("Check the quote");
  const heading = await screen.findByRole("heading", { name: "The total is correct" });
  // The page moves the focus just after the heading arrives, so wait for that first.
  await waitFor(() => expect(heading).toHaveFocus());
  heading.blur();
  rerender(page("hidden"));
  rerender(page("visible"));

  expect(heading).toBeVisible();
  expect(heading).not.toHaveFocus();
});

it("sends one check at a time", () => {
  post.mockReturnValue(new Promise(() => {}) as never);
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");
  press("Check the quote");
  expect(post).toHaveBeenCalledTimes(1);
});

const MOT_TEST = {
  testNumber: "1",
  completedDate: "2026-03-14",
  result: "PASSED",
  odometerMiles: 54120,
  defects: [
    {
      text: "Nearside front brake disc worn (1.1.14)",
      severity: "ADVISORY",
      zone: "front_left_brake",
    },
    { text: "Offside rear tyre worn", severity: "MAJOR", zone: "rear_right_tyre" },
  ],
};
const audit = (over: object = {}) => ({
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    bodyArchetype: "Hatchback",
    // The window with the car reads these, as every real answer has them.
    motStatus: "Valid",
    taxStatus: "Taxed",
    fuelType: "PETROL",
    euroStatus: "EURO 6",
    colour: "BLUE",
    engineCapacityCc: 998,
    co2Emissions: 99,
    taxDueDate: null,
    motExpiryDate: null,
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: null,
  },
  motHistory: [MOT_TEST],
  motHistoryRead: true,
  verification: {
    averageAnnualMiles: 6000,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
  ...over,
});
const PLATE = "Number plate (optional)";
/** The answer about the last MOT under each line, or null when a line has none. */
const answers = () =>
  screen
    .getAllByRole("group", { name: /^Line \d+$/ })
    .map((line) => within(line).queryByTestId("line-match"));
const mot = () => screen.findByRole("region", { name: "Your quote and the last MOT" });

it("shows which lines the last MOT recorded, with the date and the place", async () => {
  const lookup = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(audit()));
  render(<QuoteTool />);
  type(PLATE, "yp17 kri");
  type("What is it for? (optional)", "Front brake discs");
  type(PRICE, "321");
  // Between two lines of work, so that an answer under the wrong line shows.
  press("Add a discount");
  type("Discount, in pounds", "5");
  for (const text of ["Rear tyre", "New windscreen", "Labour"]) {
    press("Add a line");
    const index = screen.getAllByLabelText(PRICE).length - 1;
    // The discount has a description too, but no price.
    type("What is it for? (optional)", text, index + 1);
    type(PRICE, "10", index);
  }
  press("Check the quote");

  const region = await mot();
  // The date stands once, above the lines.
  const tested = await screen.findByText(/^The last MOT was on 14 March 2026 \(a pass\)\.$/);
  const [first] = screen.getAllByRole("group", { name: /^Line \d+$/ });
  expect(tested.compareDocumentPosition(first!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(document.body.textContent.split("14 March 2026")).toHaveLength(2);
  expect(lookup.mock.calls[0]![1]!.body).toBe('{"registrationNumber":"YP17KRI"}');
  const [discs, discount, tyre, screenLine, labour] = answers();
  // A discount is not work, so nothing is said about it.
  expect(discount).toBeNull();
  expect(discs).toHaveTextContent("Looks like this MOT item");
  expect(discs).toHaveTextContent(
    "Nearside front brake disc wornAdvisory. Front left, as you sit in the car",
  );
  expect(tyre).toHaveTextContent("Not clear");
  expect(tyre).toHaveTextContent("Offside rear tyre worn");
  expect(screenLine).toHaveTextContent(
    /No match found.*This does not mean that the work is not needed/,
  );
  expect(labour).toHaveTextContent("Not compared");
  expect(within(region).queryByText("Other items on the last MOT")).toBeNull();
  expect(
    within(region)
      .getAllByRole("listitem")
      .map(({ textContent }) => textContent),
  ).toEqual([
    "Looks like an MOT item1 line",
    "Not clear1 line",
    "No match found1 line",
    "Not compared1 line",
  ]);
  expect(screen.getByTestId("quote-car")).toHaveTextContent(/Sample data, not a real car/);
  fireEvent.click(within(region).getByRole("button", { name: "See the result for each line" }));
  expect(screen.getByRole("heading", { name: "Lines on your quote" })).toHaveFocus();
  // The car opens in a window over this one. No address holds its plate.
  expect(within(region).queryByRole("link", { name: /on the car/ })).toBeNull();
  fireEvent.click(within(region).getByRole("button", { name: "See the MOT items on the car" }));
  const car = within(screen.getByRole("dialog"));
  expect(screen.getByRole("dialog")).toHaveAccessibleName(/YP17 ?KRI/);
  // The person has not seen the answer about this car, so it is at the top, in the words of the chat's card.
  const { headline, tone } = buyerAnswer(audit() as unknown as VehicleAuditResponse);
  expect(car.getByRole("heading", { name: headline })).toBeInTheDocument();
  expect(car.getByTestId("verdict-icon")).toHaveAttribute("data-tone", tone);
});

it.each([
  [{ motHistory: [] }, /There are no MOT tests on record/],
  [{ motHistory: [], motHistoryRead: false }, /The MOT history could not be checked/],
])("says why there is nothing to compare (%j)", async (over, reason) => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(audit(over)));
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type(PRICE, "321");
  press("Check the quote");
  expect(await screen.findByText(reason)).toBeVisible();
});

it("still checks the sums when the plate is not found, and drops the answer on a new plate", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({ error: "We could not find that number plate." }, { status: 404 }),
  );
  render(<QuoteTool />);
  type(PLATE, "AB12CDI");
  type(PRICE, "321");
  press("Check the quote");
  expect(await screen.findByText("We could not find that number plate.")).toBeVisible();
  expect(screen.queryByTestId("quote-car")).toBeNull();
  expect(await screen.findByRole("heading", { name: "The total is correct" })).toBeVisible();

  type(PLATE, "");
  expect(screen.getByText("We could not find that number plate.")).toBeVisible();
  expect(screen.getByText("You changed the quote")).toBeVisible();
  press("Check the quote");
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Your quote and the last MOT" })).toBeNull(),
  );
});

const notice = () => screen.queryByText("You changed the quote");
/** Two lines, checked against a made-up last MOT. */
async function checkTwoLines() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(audit()));
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Front brake discs");
  type(PRICE, "321");
  press("Add a line");
  type("What is it for? (optional)", "Rear tyre", 1);
  type(PRICE, "10", 1);
  press("Check the quote");
  expect(await screen.findAllByTestId("line-match")).toHaveLength(2);
  await screen.findByRole("heading", { name: "The total is correct" });
  expect(notice()).toBeNull();
}

/** Under a line, or above the lines: the words that are seen in place of the old ones. */
const FROM_BEFORE = "From before your change";
const marked = (element: HTMLElement) => within(element).queryByText(FROM_BEFORE) !== null;

it.each([
  ["another word", () => type("What is it for? (optional)", "Battery"), [true, false], false],
  ["another price", () => type(PRICE, "5"), [false, false], false],
  ["another total", () => type(TOTAL, "5"), [false, false], false],
  ["another plate", () => type(PLATE, "LD21 VWI"), [true, true], true],
  ["one more line", () => press("Add a line"), [false, false], false],
  ["a line less", () => fireEvent.click(screen.getByLabelText("Remove line 1")), [false], false],
])(
  "keeps the answers after %s, and marks what is about something else",
  async (_, edit, old, date) => {
    await checkTwoLines();
    const second = screen.getAllByTestId("line-match")[1]!.textContent;
    edit();
    expect(notice()).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "The total is correct" })).toBeInTheDocument();
    const matches = screen.getAllByTestId("line-match");
    expect(matches.map(marked)).toEqual(old);
    // The one that was second still stands beside its own line, with its own words.
    expect(matches.at(-1)!.textContent).toContain("Offside rear tyre worn");
    if (!old.at(-1)) expect(matches.at(-1)!.textContent).toBe(second);
    const above = screen.getByText(/^The last MOT was on/).parentElement!;
    expect(marked(above)).toBe(date);
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(
      'You changed the quote. Press "Check the quote" for a new answer.',
    );
  },
);

it("takes the mark off a line when its words are put back", async () => {
  await checkTwoLines();
  type("What is it for? (optional)", "Battery");
  type("What is it for? (optional)", "Front brake discs");
  expect(screen.queryByText(FROM_BEFORE)).toBeNull();
  expect(notice()).toBeNull();
});

it("does not say that the quote changed after the figure is put back", async () => {
  await checkTwoLines();
  type(PRICE, "5");
  type(PRICE, "321");
  expect(notice()).toBeNull();
});

it("cannot copy a message about old figures, and writes it again after the next check", async () => {
  await checkTwoLines();
  press("Write the message");
  fireEvent.change(screen.getByRole("textbox", { name: "Your message" }), {
    target: { value: "My own words." },
  });
  const confirm = () => screen.getByRole("checkbox", { name: /^I have read this message/ });
  fireEvent.click(confirm());
  expect(screen.getByRole("button", { name: "Copy the message" })).toBeEnabled();
  type(PRICE, "5");
  expect(confirm()).toBeDisabled();
  expect(screen.getByRole("button", { name: "Copy the message" })).toBeDisabled();
  press("Check the quote");
  await waitFor(() => expect(notice()).toBeNull());
  expect(confirm()).not.toBeChecked();
  expect(confirm()).toBeEnabled();
});

it("keeps the old answers until the new ones have all arrived", async () => {
  await checkTwoLines();
  let reply: (response: Response) => void = () => {};
  vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  answer({ result: "NoTotalGiven" });
  type(PRICE, "5");
  press("Check the quote");
  expect(screen.getAllByTestId("line-match")).toHaveLength(2);
  expect(screen.getByRole("heading", { name: "The total is correct" })).toBeInTheDocument();
  await act(async () => reply(Response.json(audit())));
  expect(await screen.findByRole("heading", { name: /^The total should be/ })).toBeInTheDocument();
  expect(notice()).toBeNull();
});

it("marks a MOT answer that arrives after its line changed", async () => {
  let reply: (response: Response) => void = () => {};
  vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type(PRICE, "321");
  press("Check the quote");
  expect(await screen.findByText("Checking the last MOT...")).toBeVisible();

  type("What is it for? (optional)", "Rear tyre");
  await act(async () => reply(Response.json(audit())));
  expect(marked(answers()[0]!)).toBe(true);
  expect(notice()).toBeInTheDocument();
  expect(screen.queryByText("Checking the last MOT...")).toBeNull();
});

it.each([
  ["refused both times", () => {}],
  ["worked the first time", () => answer()],
])("does not wait for the MOT for ever when the sums are %s", async (_, first) => {
  const refused = () =>
    post.mockResolvedValue({
      error: { error: "Too many checks." },
      response: new Response(null, { status: 429 }),
    } as never);
  refused();
  first();
  const replies: ((response: Response) => void)[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(
    () => new Promise((resolve) => replies.push(resolve)),
  );
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type(PRICE, "321");
  press("Check the quote");
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  await act(async () => {});
  refused();
  press("Check the quote");
  expect(await screen.findByText("Too many checks.")).toBeVisible();
  // The last read is the one that shows.
  await act(async () => replies.at(-1)!(Response.json(audit())));
  expect(screen.queryByText("Checking the last MOT...")).toBeNull();
  expect(await screen.findByTestId("line-match")).toBeVisible();
});

it("still compares the lines when the sums are refused, and shows the tester's notes", async () => {
  post.mockResolvedValue({
    error: { error: "The discounts are more than the prices." },
    response: new Response(null, { status: 400 }),
  } as never);
  const note = {
    text: "Child seat fitted",
    severity: "ADVISORY",
    zone: "general",
    note: "PartNotSeen",
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json(audit({ motHistory: [{ ...MOT_TEST, defects: [note] }] })),
  );
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Seat belt");
  type(PRICE, "321");
  press("Check the quote");
  expect(await screen.findByText("The discounts are more than the prices.")).toBeVisible();
  const region = await mot();
  expect(await within(region).findByText(/The last MOT recorded no faults/)).toBeVisible();
  expect(answers()[0]).toHaveTextContent("Nothing recorded");
  expect(within(region).getByRole("heading", { name: "The tester also wrote" })).toBeVisible();
  expect(within(region).getByText("Child seat fitted")).toBeVisible();
});

it("shows the rest of the record: partly, may also be, other items and a same-day retest", async () => {
  const failed = {
    ...MOT_TEST,
    testNumber: "0",
    result: "FAILED",
    defects: [
      { text: "Front brake disc worn, both", severity: "PRS", zone: "front_brakes" },
      { text: "Nearside front tyre worn", severity: "MAJOR", zone: "front_left_tyre" },
      { text: "Horn not working", severity: "MAJOR", zone: "general" },
    ],
  };
  const passed = { ...MOT_TEST, defects: [failed.defects[0]] };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json(audit({ motHistory: [failed, passed] })),
  );
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Front brake disc and tyre");
  type(PRICE, "321");
  press("Check the quote");
  const region = await mot();
  await screen.findByText(/then passed a retest that day\. We compared both tests\./);
  const [line] = answers();
  expect(line).toHaveTextContent("Partly looks like this MOT item");
  expect(line).toHaveTextContent("We cannot say that the rest does");
  expect(line).toHaveTextContent(/It was put right at the test station\./);
  expect(line).toHaveTextContent(/It may also be about this:Nearside front tyre worn/);
  const others = within(region).getByText("Other items on the last MOT");
  expect(others.parentElement).toHaveTextContent("Horn not working");
});

it("gives each item its own date when the items come from tests on two days", async () => {
  const failed = {
    ...MOT_TEST,
    testNumber: "0",
    completedDate: "2026-03-10",
    result: "FAILED",
    defects: [{ text: "Horn not working", severity: "MAJOR", zone: "general" }],
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json(audit({ motHistory: [failed, MOT_TEST] })),
  );
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Front brake discs");
  type(PRICE, "321");
  press("Check the quote");
  const region = await mot();
  await screen.findByText(/^The last MOT was on 14 March 2026.*10 March 2026/);
  expect(answers()[0]).toHaveTextContent("Advisory, 14 March 2026.");
  expect(region).toHaveTextContent("Major, 10 March 2026.");
});

it("writes a message to change, confirm and copy, and never copies unread words", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  answer({ totalDifferenceGbp: 94.8, result: "WrongTotal" });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(audit()));
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Front brake discs");
  type(PRICE, "321");
  press("Add a line");
  type("What is it for? (optional)", "Rear tyre", 1);
  type(PRICE, "60", 1);
  type(TOTAL, "480");
  press("Check the quote");

  // What the MOT recorded is not ticked: it needs no question unless the driver wants one.
  expect(await screen.findByRole("checkbox", { name: "Front brake discs" })).not.toBeChecked();
  expect(screen.getByRole("checkbox", { name: "Rear tyre" })).toBeChecked();
  expect(screen.getByRole("checkbox", { name: "The VAT and the total" })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox", { name: "Front brake discs" }));
  press("Write the message");

  const box = screen.getByLabelText<HTMLTextAreaElement>("Your message");
  expect(box).toHaveFocus();
  expect(box.value).toBe(
    [
      "Hello,",
      "Thank you for the quote for YP17 KRI. Before I decide, can you help me with these questions?",
      [
        "- I make the total £385.20, but the quote says £480.00. Can you explain the difference?",
        "- Front brake discs: The MOT on 14 March 2026 recorded “Nearside front brake disc worn”. Is this work for that?",
        "- Rear tyre: Can you tell me exactly which part this is for, and why it is needed?",
      ].join("\n"),
      "Please wait for my answer before you start any work on the quote.",
      "Thank you.",
    ].join("\n\n"),
  );

  const confirm = () => screen.getByRole("checkbox", { name: /^I have read this message/ });
  const copy = () => screen.getByRole("button", { name: /Copy the message|Message copied/ });
  expect(copy()).toBeDisabled();
  fireEvent.click(confirm());
  expect(copy()).toBeEnabled();

  // A change to the words, or to what to ask, needs a new yes.
  fireEvent.change(box, { target: { value: "Hi, one question." } });
  expect(confirm()).not.toBeChecked();
  expect(copy()).toBeDisabled();
  fireEvent.click(confirm());
  fireEvent.click(screen.getByRole("checkbox", { name: "The VAT and the total" }));
  expect(copy()).toBeDisabled();
  expect(box).toHaveValue("Hi, one question.");

  fireEvent.click(confirm());
  await act(async () => fireEvent.click(copy()));
  expect(writeText).toHaveBeenCalledExactlyOnceWith("Hi, one question.");
  expect(copy()).toHaveTextContent("Message copied");
  expect(post).toHaveBeenCalledTimes(1);

  press("Write it again, without my changes");
  expect(box.value).toMatch(/^Hello,/);
  expect(copy()).toBeDisabled();
  vi.unstubAllGlobals();
});

it("asks about any line when there is no plate, and says when the copy fails", async () => {
  vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");
  const line = await screen.findByRole("checkbox", { name: "The line for £321.00" });
  expect(line).not.toBeChecked();
  expect(screen.getByRole("button", { name: "Write the message" })).toBeDisabled();
  fireEvent.click(line);
  press("Write the message");
  const box = screen.getByLabelText<HTMLTextAreaElement>("Your message");
  expect(box.value).toContain(
    "Thank you for the quote. Before I decide, can you help me with this question?",
  );
  expect(box.value).toContain(
    "\n\nThe line for £321.00: What does this cover, and why is it needed?\n\n",
  );
  fireEvent.click(screen.getByRole("checkbox", { name: /^I have read this message/ }));
  await act(async () => press("Copy the message"));
  expect(
    screen.getByRole("button", { name: "Could not copy. Select the text instead." }),
  ).toBeVisible();
  vi.unstubAllGlobals();
});

it("keeps the person's own words when the quote changes, and asks for a new yes", async () => {
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");
  fireEvent.click(await screen.findByRole("checkbox", { name: "The line for £321.00" }));
  press("Write the message");
  type("Your message", "My own words.");
  fireEvent.click(screen.getByRole("checkbox", { name: /^I have read this message/ }));

  type(PRICE, "300");
  // The message stays with the old answer, and cannot be copied.
  expect(screen.getByLabelText("Your message")).toHaveValue("My own words.");
  expect(screen.getByRole("button", { name: "Copy the message" })).toBeDisabled();
  press("Check the quote");
  expect(await screen.findByText(/You wrote this before the quote was last checked/)).toBeVisible();
  expect(screen.getByLabelText("Your message")).toHaveValue("My own words.");
  expect(screen.getByRole("button", { name: "Copy the message" })).toBeDisabled();

  // An empty message has nothing to confirm.
  type("Your message", " ");
  expect(screen.getByRole("checkbox", { name: /^I have read this message/ })).toBeDisabled();
});

it("does not say that new words are copied when an old copy finishes late", async () => {
  let finish: () => void = () => {};
  const writeText = () => new Promise<void>((resolve) => (finish = resolve));
  vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
  render(<QuoteTool />);
  type(PRICE, "321");
  press("Check the quote");
  fireEvent.click(await screen.findByRole("checkbox", { name: "The line for £321.00" }));
  press("Write the message");
  fireEvent.click(screen.getByRole("checkbox", { name: /^I have read this message/ }));
  press("Copy the message");
  type("Your message", "New words.");
  await act(async () => finish());
  expect(screen.getByRole("button", { name: "Copy the message" })).toBeDisabled();
  expect(screen.queryByText("Message copied")).toBeNull();
  vi.unstubAllGlobals();
});

it("waits for the MOT before it offers a message", async () => {
  let reply: (response: Response) => void = () => {};
  vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  render(<QuoteTool />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Rear tyre");
  type(PRICE, "60");
  press("Check the quote");
  await screen.findByRole("heading", { name: "The total is correct" });
  expect(screen.queryByRole("region", { name: "Ask the garage" })).toBeNull();
  await act(async () => reply(Response.json(audit())));
  expect(await screen.findByRole("checkbox", { name: "Rear tyre" })).toBeChecked();
});
