import { Activity } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/browser";
import type { RightsReport } from "@/lib/rights/rightsForm";

import RightsPage from "./page";

vi.mock("@/lib/api/browser", () => ({ api: { GET: vi.fn(), POST: vi.fn() } }));
// Vitest gives a picture's address only, and Next.js needs its size too.
vi.mock("@/assets/rights-hero.webp", () => ({
  default: { src: "/rights-hero.webp", width: 1280, height: 720 },
}));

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
const check = () => fireEvent.click(screen.getByRole("button", { name: "Check my rights" }));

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

it("shows the person's place in words, with the dates from the API", async () => {
  render(<RightsPage />);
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
  expect(screen.getByText(/You paid by credit card/)).toBeInTheDocument();
});

it("does not say that the law assumes a fault for a return in the first 30 days", async () => {
  render(<RightsPage />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  expect(screen.getByText(/You may need to show that the fault was there/)).toBeInTheDocument();
  expect(screen.queryByText(/The law treats the fault as there from the start/)).toBeNull();
});

it("says when today is the last day", async () => {
  today("2026-04-09");
  render(<RightsPage />);
  fillIn();
  check();
  expect(
    await screen.findByRole("heading", { name: /today is the last day to return it/ }),
  ).toBeInTheDocument();
});

it("still helps when the fault showed in the six months but they are over now", async () => {
  today("2026-10-01");
  answer({ tier: "SixMonthRepairOrReplace" });
  render(<RightsPage />);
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
    render(<RightsPage />);
    fillIn({ received, fault });
    check();
    await screen.findByRole("heading", { name: /^(You can still ask|If the car is faulty)/ });
    if (warning) expect(screen.getByText(warning)).toBeInTheDocument();
    else expect(screen.queryByText(/too late to go to court/)).toBeNull();
  },
);

it("never shows dealer rights for a private sale, and does not ask the API", () => {
  render(<RightsPage />);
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
  render(<RightsPage />);
  fillIn(dates);
  check();
  const field = screen.getByLabelText("received" in dates ? GOT : FAULT);
  await waitFor(() => expect(field).toHaveFocus());
  expect(field).toHaveAccessibleDescription(expect.stringContaining(message));
  expect(field).toBeInvalid();
  expect(post).not.toHaveBeenCalled();
});

it("says that a date is not finished", async () => {
  render(<RightsPage />);
  fillIn({ received: "" });
  Object.defineProperty(screen.getByLabelText(GOT), "validity", { value: { badInput: true } });
  check();
  expect(screen.getByLabelText(GOT)).toHaveAccessibleDescription(
    expect.stringContaining("Finish the date. It needs a day, a month and a year."),
  );
});

it("tells a finance customer to deal with the finance company", async () => {
  render(<RightsPage />);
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
  render(<RightsPage />);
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
      <RightsPage />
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
  render(<RightsPage />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent("check the date on your device");
});

it("asks for everything that is missing", async () => {
  render(<RightsPage />);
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
  render(<RightsPage />);
  fillIn();
  check();
  await screen.findByRole("heading", { name: RETURN });
  setDate(FAULT, "2026-03-16");
  expect(screen.queryByRole("heading", { name: RETURN })).toBeNull();
  expect(screen.queryByText("You are here")).toBeNull();
});

it("keeps the answers when the API cannot be reached", async () => {
  post.mockRejectedValue(new Error("offline"));
  render(<RightsPage />);
  fillIn();
  check();
  expect(await screen.findByRole("alert")).toHaveTextContent("They are still here. Try again.");
  expect(screen.getByLabelText(GOT)).toHaveValue("2026-03-10");
});

it("keeps the law's own words closed, and links every statement to its source", async () => {
  render(<RightsPage />);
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
    // The law comes first, but a chargeback is not a law. Only two other sites may explain a rule.
    if (!statement.textContent!.includes("chargeback")) {
      expect(links[0]!.href).toMatch(/^https:\/\/www\.legislation\.gov\.uk\//);
    }
    for (const link of links) {
      expect(link.href).toMatch(
        /^https:\/\/www\.(legislation\.gov|financial-ombudsman\.org|citizensadvice\.org)\.uk\//,
      );
    }
  }
});
