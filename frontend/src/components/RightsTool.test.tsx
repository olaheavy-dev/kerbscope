import { Activity } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/browser";
import type { RightsReport } from "@/lib/rights/rightsForm";
import { pressAsSoonAsShown } from "@/testing/pressAsSoonAsShown";

import { RightsTool } from "./RightsTool";

vi.mock("@/lib/api/browser", () => ({ api: { GET: vi.fn(), POST: vi.fn() } }));

const post = vi.mocked(api.POST);

const REPORT: RightsReport = {
  tier: "ShortTermRightToReject",
  daysSincePurchase: 10,
  daysRemainingInCurrentWindow: 20,
  creditCardLiability: "NotCreditCard",
  statutoryCitation: "",
  summary: "",
  lastDayToReject: "2026-04-09",
  lastDayOfSixMonths: "2026-09-09",
};

function answer(report: Partial<RightsReport> = {}) {
  post.mockResolvedValue({
    data: { ...REPORT, ...report },
    response: new Response(null, { status: 200 }),
  } as never);
}

const GOT = "When did you get the car?";
const FAULT = "When did you first notice the fault?";
const choose = (name: string) => fireEvent.click(screen.getByRole("radio", { name }));
const setDate = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const check = () => fireEvent.click(screen.getByRole("button", { name: "Check your rights" }));

function fillIn({ received = "2026-03-10", fault = "2026-03-15", payment = "Credit card" } = {}) {
  choose("A dealer");
  setDate(GOT, received);
  setDate(FAULT, fault);
  choose(payment);
}

function today(day: string) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T12:00:00Z`) });
}

beforeEach(() => {
  post.mockReset();
  answer();
  today("2026-03-20");
});
afterEach(() => {
  vi.useRealTimers();
});

const RETURN = "If the car is faulty, you can return it for a full refund until 9 April 2026";

it.each([false, true])(
  "checks the rights without the popover, explanation open: %s",
  async (opened) => {
    const { showPopover, hidePopover } = HTMLElement.prototype;
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
    try {
      const { unmount } = render(<RightsTool />);
      if (opened) fireEvent.click(screen.getByRole("button", { name: "About dealers" }));
      fillIn();
      check();
      expect(await screen.findByRole("heading", { name: RETURN })).toBeInTheDocument();
      unmount();
    } finally {
      Object.assign(HTMLElement.prototype, { showPopover, hidePopover });
    }
  },
);

it("shows the person's place in words, with the dates from the API", async () => {
  render(<RightsTool />);
  fillIn();
  check();

  const heading = await screen.findByRole("heading", { name: RETURN });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(post).toHaveBeenCalledWith(
    "/v1/verifiers/cra-window",
    expect.objectContaining({
      body: {
        purchaseDate: "2026-03-10",
        faultReportedDate: "2026-03-15",
        sellerType: "Dealer",
        paymentMethod: "CreditCard",
      },
    }),
  );
  const here = screen.getByText("You are here").closest("li")!;
  expect(here).toHaveAttribute("aria-current", "step");
  expect(here).toHaveTextContent("The first 30 days");
  expect(here).toHaveTextContent("Until 9 April 2026");
  expect(screen.getByText("For a fault that shows after 9 September 2026")).toBeInTheDocument();
  expect(screen.getByText(/^You paid by credit card\. If/)).toBeInTheDocument();
});

const CHANGE = "Change my answers";
const section = (name: string | RegExp) =>
  screen.getByRole("heading", { name }).closest("section")!;

it("folds the form into one line after an answer, and opens it with the answers kept", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  const given = screen.getByRole("region", { name: "Your answers" });
  expect(given).toHaveTextContent(
    "A dealer, 10 March 2026. Fault noticed 15 March 2026. Credit card.",
  );
  expect(screen.queryByLabelText(GOT)).toBeNull();

  fireEvent.click(within(given).getByRole("button", { name: CHANGE }));
  await waitFor(() => expect(screen.getByRole("radio", { name: "A dealer" })).toHaveFocus());
  expect(screen.getByLabelText(GOT)).toHaveValue("2026-03-10");
  expect(screen.queryByRole("region", { name: "Your answers" })).toBeNull();
  // The answer still fits the answers above it, until one of them changes.
  expect(screen.getByRole("heading", { name: RETURN })).toBeInTheDocument();
  check();
  expect(await screen.findByRole("region", { name: "Your answers" })).toBeInTheDocument();
});

it("has no heading inside a span, which HTML does not allow", async () => {
  const { container } = render(<RightsTool />);
  expect(container.querySelector("span :is(h2, h3, p, div)")).toBeNull();
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  expect(container.querySelector("span :is(h2, h3, p, div)")).toBeNull();
});

it("folds the form after a private sale too, and keeps every limit of that sale open", () => {
  render(<RightsTool />);
  choose("A private seller");
  check();
  expect(screen.getByRole("region", { name: "Your answers" })).toHaveTextContent(
    "A private seller.",
  );
  const result = section("The dealer rules do not cover a private sale");
  expect(result.querySelectorAll("li")).toHaveLength(4);
  expect(result.querySelector("details")).toBeNull();
});

it.each([
  ["Credit card", "You paid by credit card", 5, false],
  // The 120 days to ask a bank for the money back stand in this one, so they must be in view.
  [
    "Debit card, bank transfer, cash or a bank loan",
    "If you paid by debit card or with a loan",
    3,
    true,
  ],
])("puts who else can pay in one row, paid by %s", async (payment, title, count, isOpen) => {
  render(<RightsTool />);
  fillIn({ payment });
  check();
  const result = (await screen.findByRole("heading", { name: RETURN })).closest("section")!;
  const row = within(result).getByText(title).closest("details")!;
  expect(row.open).toBe(isOpen);
  expect(row.querySelectorAll("li")).toHaveLength(count);
  // The person can close it, or open it, and it stays so.
  row.open = !isOpen;
  fireEvent.click(screen.getByRole("button", { name: "Start the letter" }));
  expect(row.open).toBe(!isOpen);
  expect(result.querySelectorAll("li")).toHaveLength(4 + count);
});

it.each(["Hire purchase (HP)", "PCP finance"])(
  "keeps the finance company in view: %s",
  async (payment) => {
    render(<RightsTool />);
    fillIn({ payment });
    check();
    const result = (await screen.findByRole("heading", { name: RETURN })).closest("section")!;
    expect(result.querySelectorAll("details")).toHaveLength(1);
    expect(
      within(result)
        .getByText(/usually owns the car/)
        .closest("details"),
    ).toBeNull();
  },
);

it("keeps the time limits closed, with their names in view, and their dates after an answer", async () => {
  render(<RightsTool />);
  const before = [...section("The three time limits").querySelectorAll("details")];
  expect(before.map(({ open }) => open)).toEqual([false, false, false]);
  expect(before.map((row) => row.querySelector("summary")!.textContent)).toEqual([
    "The first 30 days",
    "Up to six months",
    "After six months",
  ]);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  const rows = [...section("The three time limits").querySelectorAll("details")];
  expect(rows.map(({ open }) => open)).toEqual([false, false, false]);
  expect(rows.map((row) => row.querySelector("summary")!.textContent)).toEqual([
    "The first 30 daysYou are hereUntil 9 April 2026",
    "Up to six monthsFor a fault that shows by 9 September 2026",
    "After six monthsFor a fault that shows after 9 September 2026",
  ]);
});

it("goes to the first question when the person changes the answers as soon as they can", async () => {
  render(<RightsTool />);
  const pressed = pressAsSoonAsShown(CHANGE);
  fillIn();
  check();
  await waitFor(() => expect(pressed()).toBe(1));
  await waitFor(() => expect(screen.getByRole("radio", { name: "A dealer" })).toHaveFocus());
});

it("opens the letter form when the person asks, and keeps it open", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: "Write to the dealer" });
  expect(screen.queryByLabelText("What is wrong with the car?")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Start the letter" }));
  await waitFor(() =>
    expect(screen.getByRole("radio", { name: "Return the car for a full refund" })).toHaveFocus(),
  );
  fireEvent.change(screen.getByLabelText("What is wrong with the car?"), {
    target: { value: "It stalls." },
  });
  fireEvent.click(screen.getByRole("button", { name: CHANGE }));
  setDate(FAULT, "2026-03-16");
  check();
  expect(await screen.findByLabelText("What is wrong with the car?")).toHaveValue("It stalls.");
});

it("says that a failed repair can change the letter, before the form is open", async () => {
  answer({ tier: "SixMonthRepairOrReplace" });
  render(<RightsTool />);
  fillIn();
  check();
  expect(await screen.findByText("Has a repair already failed?")).toBeInTheDocument();
  expect(screen.queryByLabelText("What is wrong with the car?")).toBeNull();
});

it("does not say that the law assumes a fault for a return in the first 30 days", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  expect(screen.getByText(/You will need to show that the fault was there/)).toBeInTheDocument();
  expect(screen.queryByText(/The law treats the fault as there from the start/)).toBeNull();
});

it("says when today is the last day", async () => {
  today("2026-04-09");
  render(<RightsTool />);
  fillIn();
  check();
  expect(
    await screen.findByRole("heading", { name: /today is the last day to return it/ }),
  ).toBeInTheDocument();
});

it("still helps when the fault showed in the six months but they are over now", async () => {
  today("2026-10-01");
  answer({ tier: "SixMonthRepairOrReplace" });
  render(<RightsTool />);
  fillIn({ fault: "2026-08-01" });
  check();
  await screen.findByRole("heading", { name: /free repair or a replacement/ });
  const here = screen.getByText("Your fault is covered here").closest("li")!;
  expect(here).toHaveTextContent("For a fault that shows by 9 September 2026");
  expect(screen.queryByText("You are here")).toBeNull();
  expect(screen.getByText(/ended on 9 April 2026/)).toBeInTheDocument();
});

it.each([
  ["BeyondSixMonths", "2021-04-01", "2025-04-01", null],
  ["BeyondSixMonths", "2020-04-01", "2025-04-01", /more than five years ago, so in Scotland/],
  ["BeyondSixMonths", "2019-04-01", "2025-04-01", /more than six years ago/],
  ["SixMonthRepairOrReplace", "2021-04-01", "2021-05-01", null],
  ["SixMonthRepairOrReplace", "2020-04-01", "2020-05-01", /more than five years ago/],
  ["SixMonthRepairOrReplace", "2018-01-10", "2018-03-01", /more than six years ago/],
] as const)(
  "%s from %s: warns when it may be too late for court",
  async (tier, received, fault, warning) => {
    answer({ tier });
    render(<RightsTool />);
    fillIn({ received, fault });
    check();
    await screen.findByRole("heading", { name: /^(You can still ask|If the car is faulty)/ });
    if (warning) expect(screen.getByText(warning)).toBeInTheDocument();
    else expect(screen.queryByText(/too late to go to court/)).toBeNull();
  },
);

it("never shows dealer rights for a private sale, and does not ask the API", () => {
  render(<RightsTool />);
  fillIn();
  choose("A private seller");
  check();
  expect(
    screen.getByRole("heading", { name: "The dealer rules do not cover a private sale" }),
  ).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  expect(screen.queryByText(/full refund|free repair or a replacement/)).toBeNull();
  expect(screen.queryByRole("heading", { name: "The three time limits" })).toBeNull();
  expect(screen.queryByText("Read the words of the law")).toBeNull();
});

it.each([
  [{ received: "2026-03-21" }, "This date is in the future. Check the date on your paperwork."],
  [{ fault: "2026-03-09" }, "This is before the day you got the car. Check both dates."],
  [
    { fault: "2026-03-21" },
    "This date is in the future. Enter the day you first noticed the fault.",
  ],
  [
    { received: "2015-09-30" },
    "We can only check cars from 1 October 2015, when this law started.",
  ],
])("explains a date that cannot be right: %o", async (dates, message) => {
  render(<RightsTool />);
  fillIn(dates);
  check();
  const field = screen.getByLabelText("received" in dates ? GOT : FAULT);
  await waitFor(() => expect(field).toHaveFocus());
  expect(field).toHaveAccessibleDescription(expect.stringContaining(message));
  expect(field).toBeInvalid();
  expect(post).not.toHaveBeenCalled();
});

it("says that a date is not finished", async () => {
  render(<RightsTool />);
  fillIn({ received: "" });
  Object.defineProperty(screen.getByLabelText(GOT), "validity", { value: { badInput: true } });
  check();
  expect(screen.getByLabelText(GOT)).toHaveAccessibleDescription(
    expect.stringContaining("Finish the date. It needs a day, a month and a year."),
  );
});

it("tells a finance customer to deal with the finance company", async () => {
  render(<RightsTool />);
  fillIn({ payment: "PCP finance" });
  check();
  const result = (await screen.findByRole("heading", { name: RETURN })).closest("section")!;
  const [first, ...others] = [...result.querySelectorAll("li")].map((item) => item.textContent);
  expect(first).toContain("usually against the finance company, not the dealer");
  expect(others.join(" ")).toContain("Tell the finance company and the dealer");
  expect(others.join(" ")).toContain("When the finance company agrees to the refund");
  expect(others.join(" ")).not.toMatch(/the dealer (must|agrees|can|shows)/i);
});

it("removes an answer from yesterday when the person comes back", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  fireEvent(document, new Event("visibilitychange"));
  expect(screen.getByRole("heading", { name: RETURN })).toBeInTheDocument();
  today("2026-03-21");
  // The page starts to listen for a return just after the answer appears, so try until it does.
  await waitFor(() => {
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.queryByRole("heading", { name: RETURN })).toBeNull();
  });
});

it("removes an answer from yesterday when the person returns from another page", async () => {
  // Next.js hides a page that a person leaves in this way, and keeps what is on it.
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <RightsTool />
    </Activity>
  );
  const { rerender } = render(page("visible"));
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  rerender(page("hidden"));
  rerender(page("visible"));
  expect(screen.getByRole("heading", { name: RETURN })).toBeInTheDocument();
  rerender(page("hidden"));
  today("2026-03-21");
  rerender(page("visible"));
  expect(screen.queryByRole("heading", { name: RETURN })).toBeNull();
});

it("asks about the dates when the API refuses them", async () => {
  post.mockResolvedValue({ error: {}, response: new Response(null, { status: 400 }) } as never);
  render(<RightsTool />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent("check the date on your device");
});

it("says that it is a limit, and when to try again", async () => {
  const limit = "You have asked a lot in a short time. Wait a moment and try again.";
  post.mockResolvedValue({
    error: { error: limit },
    response: new Response(null, { status: 429 }),
  } as never);
  const { container } = render(<RightsTool />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent(limit);
  expect(container).not.toHaveTextContent("We could not check your dates");
  // Nothing is broken, so nothing is red, and the answers are still there.
  expect(container.querySelector("[class*=status-danger]")).toBeNull();
  expect(screen.getByLabelText(GOT)).toHaveValue("2026-03-10");
  // The next try takes the line away.
  answer();
  check();
  await screen.findByRole("heading", { name: RETURN });
  expect(screen.queryByRole("alert")).toBeNull();
});

// A limit for the day names the car checks or the ratings, which would be untrue here.
it.each([
  "Something that we do not know.",
  "You have reached today's limit for car checks. You can check more cars after midnight.",
])("keeps its own words for any other refusal: %s", async (error) => {
  post.mockResolvedValue({
    error: { error },
    response: new Response(null, { status: 503 }),
  } as never);
  render(<RightsTool />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent("We could not check your dates");
  expect(screen.queryByText(/today's limit/)).toBeNull();
});

it("asks for everything that is missing", async () => {
  render(<RightsTool />);
  check();
  await waitFor(() => expect(screen.getByRole("radio", { name: "A dealer" })).toHaveFocus());
  for (const problem of [
    "Choose who sold you the car.",
    "Enter the day you got the car.",
    "Enter the day you first noticed the fault.",
    "Choose how you paid.",
  ]) {
    expect(screen.getByText(problem)).toBeInTheDocument();
  }
});

it("takes the answer away when a date changes", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  fireEvent.click(screen.getByRole("button", { name: CHANGE }));
  setDate(FAULT, "2026-03-16");
  expect(screen.queryByRole("heading", { name: RETURN })).toBeNull();
  expect(screen.queryByText("You are here")).toBeNull();
});

it("keeps the answers when the API cannot be reached", async () => {
  post.mockRejectedValue(new Error("offline"));
  render(<RightsTool />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent("They are still here. Try again.");
  expect(screen.getByLabelText(GOT)).toHaveValue("2026-03-10");
});

it("keeps the law's own words closed, and links every statement to its source", async () => {
  render(<RightsTool />);
  fillIn();
  check();
  const result = (await screen.findByRole("heading", { name: RETURN })).closest("section")!;
  expect(
    within(result).getByText("Read the words of the law").closest("details"),
  ).not.toHaveAttribute("open");
  const statements = [
    ...result.querySelectorAll("li"),
    ...screen
      .getByRole("heading", { name: "The three time limits" })
      .closest("section")!
      .querySelectorAll("li"),
    ...screen
      .getByRole("heading", { name: "When these rules may not help" })
      .closest("section")!
      .querySelectorAll("li"),
  ];
  expect(statements.length).toBeGreaterThan(10);
  for (const statement of statements) {
    const links = [...statement.querySelectorAll("a")];
    expect(links.length, statement.textContent!).toBeGreaterThan(0);
    // The law comes first, but a chargeback is not a law. Only three other sites may explain a rule.
    if (!statement.textContent!.includes("chargeback")) {
      expect(links[0]!.href).toMatch(/^https:\/\/www\.legislation\.gov\.uk\//);
    }
    for (const link of links) {
      expect(link.href).toMatch(
        /^https:\/\/www\.(legislation\.gov|financial-ombudsman\.org|citizensadvice\.org|nidirect\.gov)\.uk\//,
      );
    }
  }
});
