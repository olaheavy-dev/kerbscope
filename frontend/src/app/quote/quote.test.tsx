import { Activity } from "react";

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/browser";

import QuotePage from "./page";

vi.mock("@/lib/api/browser", () => ({ api: { GET: vi.fn(), POST: vi.fn() } }));

const post = vi.mocked(api.POST);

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
  render(<QuotePage />);
  type("What is it for? (optional)", "Front brake pads");
  type(PRICE, "£321");
  type(TOTAL, "385.20");
  press("Check the sums");

  const heading = await screen.findByRole("heading", { name: "The sums add up" });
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
  render(<QuotePage />);
  type(PRICE, "321");
  type(TOTAL, "480");
  press("Check the sums");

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
  render(<QuotePage />);
  type(PRICE, "321");
  type(TOTAL, "300");
  press("Check the sums");

  expect(
    await screen.findByRole("heading", { name: "The total is £85.20 less than it should be" }),
  ).toBeInTheDocument();
});

it("names a wrong VAT amount, and says that the total is wrong too", async () => {
  answer({ vatDifferenceGbp: 10, totalDifferenceGbp: 10, result: "WrongVat" });
  render(<QuotePage />);
  type(PRICE, "321");
  type(VAT, "74.20");
  type(TOTAL, "395.20");
  press("Check the sums");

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
  render(<QuotePage />);
  type(PRICE, "321");
  type(TOTAL, "385.19");
  press("Check the sums");

  await screen.findByRole("heading", { name: "The sums add up" });
  expect(screen.getByText(/a difference this small is normal/i)).toBeInTheDocument();
});

it("says what the total should be when none was typed", async () => {
  answer({ totalDifferenceGbp: null, result: "NoTotalGiven" });
  render(<QuotePage />);
  type(PRICE, "321");
  press("Check the sums");

  expect(
    await screen.findByRole("heading", { name: "The total should be £385.20" }),
  ).toBeInTheDocument();
});

it("asks for no VAT when there is none", async () => {
  render(<QuotePage />);
  fireEvent.click(screen.getByLabelText("No VAT on this line, such as an MOT fee"));
  type(VAT, "20");
  fireEvent.click(screen.getByLabelText("There is no VAT"));
  expect(screen.queryByLabelText(VAT)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("No VAT on this line, such as an MOT fee")).toBeNull();
  type(PRICE, "50");
  press("Check the sums");

  await waitFor(() => expect(post).toHaveBeenCalled());
  expect(post.mock.calls[0]?.[1]).toMatchObject({ body: { vatMode: "None", statedVatGbp: null } });
  await screen.findByRole("table");
  expect(screen.queryByRole("rowheader", { name: "VAT at 20%" })).not.toBeInTheDocument();
});

it("adds, changes and removes lines, and drops an old result", async () => {
  render(<QuotePage />);
  type(PRICE, "100");
  press("Add a line");
  expect(screen.getAllByLabelText("What is it for? (optional)")[1]).toHaveFocus();
  type(PRICE, "20", 1);
  press("Add a discount");
  type("Discount, in pounds", "10");
  press("Check the sums");
  await screen.findByRole("heading", { name: "The sums add up" });
  expect(post.mock.calls[0]?.[1]).toMatchObject({
    body: { lines: [{ amountGbp: 100 }, { amountGbp: 20 }, { amountGbp: -10 }] },
  });

  type(PRICE, "30", 1);
  expect(screen.queryByRole("heading", { name: "The sums add up" })).not.toBeInTheDocument();

  press("Remove line 2");
  expect(screen.getAllByLabelText(PRICE)).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Add a line" })).toHaveFocus();
  press("Remove line 2");
  expect(screen.queryByRole("button", { name: /^Remove/ })).not.toBeInTheDocument();
});

it("says what is wrong with each field, and goes to the first one", () => {
  render(<QuotePage />);
  press("Add a line");
  type(PRICE, "45.555", 1);
  type(TOTAL, "-5");
  press("Check the sums");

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
  render(<QuotePage />);
  type(PRICE, price);
  press("Check the sums");
  expect(screen.getByLabelText(PRICE)).toHaveAccessibleDescription(new RegExp(problem));
});

it("keeps the figures when the check fails, and can try again", async () => {
  post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  render(<QuotePage />);
  type(PRICE, "321");
  press("Check the sums");

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "We could not check the sums just now. Your figures are still here.",
  );
  expect(screen.getByLabelText(PRICE)).toHaveValue("321");
  press("Check the sums");
  await screen.findByRole("heading", { name: "The sums add up" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("shows the reason when the figures are refused", async () => {
  post.mockResolvedValueOnce({
    error: { error: "The discounts are more than the prices." },
    response: new Response(null, { status: 400 }),
  } as never);
  render(<QuotePage />);
  type(PRICE, "-5");
  press("Check the sums");
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The discounts are more than the prices.",
  );
});

it("ignores an answer to figures that have changed since", async () => {
  let finish: (answer: unknown) => void = () => {};
  post.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)) as never);
  render(<QuotePage />);
  type(PRICE, "321");
  press("Check the sums");
  type(PRICE, "400");
  finish({ data: REPORT, response: new Response(null, { status: 200 }) });

  await act(() => new Promise((resolve) => setTimeout(resolve)));
  expect(screen.queryByRole("heading", { name: "The sums add up" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Check the sums" })).toBeEnabled();
});

it("says what it cannot tell, and links to the official VAT pages", () => {
  render(<QuotePage />);
  expect(screen.getByText(/We cannot tell you if a price is fair/)).toBeInTheDocument();
  const help = screen.getByRole("region", { name: "VAT on a garage quote" });
  expect(within(help).getByRole("link", { name: /Check a VAT number/ })).toHaveAttribute(
    "href",
    "https://www.gov.uk/check-uk-vat-number",
  );
});

it("asks about the VAT choice when the lines alone make the total", async () => {
  answer({ totalDifferenceGbp: -64.2, result: "WrongTotal" });
  render(<QuotePage />);
  type(PRICE, "321");
  type(TOTAL, "321");
  press("Check the sums");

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
  render(<QuotePage />);
  type(PRICE, "321");
  type(VAT, example.stated);
  type(TOTAL, "385.25");
  press("Check the sums");

  await screen.findByRole("heading", { name: "The total is £0.05 more than it should be" });
  expect(screen.queryAllByText(/this may only be rounding/)).toHaveLength(example.mentions ? 1 : 0);
});

it("does not move the focus again when a person comes back to the page", async () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <QuotePage />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  type(PRICE, "321");
  press("Check the sums");
  const heading = await screen.findByRole("heading", { name: "The sums add up" });
  heading.blur();
  rerender(page("hidden"));
  rerender(page("visible"));

  expect(heading).toBeVisible();
  expect(heading).not.toHaveFocus();
});

it("sends one check at a time", () => {
  post.mockReturnValue(new Promise(() => {}) as never);
  render(<QuotePage />);
  type(PRICE, "321");
  press("Check the sums");
  press("Check the sums");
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
  },
  motHistory: [MOT_TEST],
  motHistoryRead: true,
  verification: {},
  provenance: { vehicleSource: "mock", motSource: "mock" },
  ...over,
});
const PLATE = "Number plate (optional)";
const mot = () => screen.findByRole("region", { name: "Your quote and the last MOT" });

it("shows which lines the last MOT recorded, with the date and the place", async () => {
  const lookup = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(audit()));
  render(<QuotePage />);
  type(PLATE, "yp17 kri");
  type("What is it for? (optional)", "Front brake discs");
  type(PRICE, "321");
  for (const text of ["Rear tyre", "New windscreen", "Labour"]) {
    press("Add a line");
    const index = screen.getAllByLabelText(PRICE).length - 1;
    type("What is it for? (optional)", text, index);
    type(PRICE, "10", index);
  }
  press("Add a discount");
  type("Discount, in pounds", "5");
  press("Check the sums and the MOT");

  const region = await mot();
  await within(region).findByText(/The last MOT was on 14 March 2026 \(a pass\)/);
  expect(lookup.mock.calls[0]![1]!.body).toBe('{"registrationNumber":"YP17KRI"}');
  const [discs, tyre, screenLine, labour, ...rest] = within(region)
    .getAllByRole("listitem")
    .filter((item) => within(item).queryByRole("heading"));
  expect(rest).toEqual([]);
  expect(discs).toHaveTextContent("Looks like this MOT item");
  expect(discs).toHaveTextContent(
    "Nearside front brake disc wornAdvisory, 14 March 2026. Front left, as you sit in the car",
  );
  expect(tyre).toHaveTextContent("Not clear");
  expect(tyre).toHaveTextContent("Offside rear tyre worn");
  expect(screenLine).toHaveTextContent(
    /No match found.*This does not mean that the work is not needed/,
  );
  expect(labour).toHaveTextContent("Not compared");
  expect(
    within(region).queryByText("Also on the last MOT. We did not link these to a line"),
  ).toBeNull();
  expect(within(region).getByText(/Sample data, not a real car/)).toBeVisible();
  expect(within(region).getByRole("link", { name: /on the car/ })).toHaveAttribute(
    "href",
    "/cases/YP17KRI#the-car",
  );
});

it.each([
  [{ motHistory: [] }, /There are no MOT tests on record/],
  [{ motHistory: [], motHistoryRead: false }, /The MOT history could not be checked/],
])("says why there is nothing to compare (%j)", async (over, reason) => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(audit(over)));
  render(<QuotePage />);
  type(PLATE, "YP17KRI");
  type(PRICE, "321");
  press("Check the sums and the MOT");
  expect(await screen.findByText(reason)).toBeVisible();
});

it("still checks the sums when the plate is not found, and drops the answer on a new plate", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({ error: "We could not find that number plate." }, { status: 404 }),
  );
  render(<QuotePage />);
  type(PLATE, "AB12CDI");
  type(PRICE, "321");
  press("Check the sums and the MOT");
  expect(await screen.findByText("We could not find that number plate.")).toBeVisible();
  expect(await screen.findByRole("heading", { name: "The sums add up" })).toBeVisible();

  type(PLATE, "");
  expect(screen.queryByText("We could not find that number plate.")).toBeNull();
  press("Check the sums");
  await screen.findByRole("heading", { name: "The sums add up" });
  expect(screen.queryByRole("region", { name: "Your quote and the last MOT" })).toBeNull();
});

it("ignores a late MOT answer to lines that have changed since", async () => {
  let reply: (response: Response) => void = () => {};
  vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise((resolve) => (reply = resolve)));
  render(<QuotePage />);
  type(PLATE, "YP17KRI");
  type(PRICE, "321");
  press("Check the sums and the MOT");
  expect(await screen.findByText("Reading the last MOT...")).toBeVisible();

  type("What is it for? (optional)", "Rear tyre");
  await act(async () => reply(Response.json(audit())));
  expect(screen.queryByRole("region", { name: "Your quote and the last MOT" })).toBeNull();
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
  render(<QuotePage />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Seat belt");
  type(PRICE, "321");
  press("Check the sums and the MOT");
  expect(await screen.findByText("The discounts are more than the prices.")).toBeVisible();
  const region = await mot();
  expect(await within(region).findByText("Nothing recorded")).toBeVisible();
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
  render(<QuotePage />);
  type(PLATE, "YP17KRI");
  type("What is it for? (optional)", "Front brake disc and tyre");
  type(PRICE, "321");
  press("Check the sums and the MOT");
  const region = await mot();
  await within(region).findByText(/then passed a retest that day\. We compared both tests\./);
  const [line] = within(region)
    .getAllByRole("listitem")
    .filter((item) => within(item).queryByRole("heading"));
  expect(line).toHaveTextContent("Partly looks like this MOT item");
  expect(line).toHaveTextContent("We cannot say that the rest does");
  expect(line).toHaveTextContent(/It was put right at the test station\./);
  expect(line).toHaveTextContent(/It may also be about this:Nearside front tyre worn/);
  const others = within(region).getByText("Also on the last MOT. We did not link these to a line");
  expect(others.parentElement).toHaveTextContent("Horn not working");
});
