import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { QuoteCard, RightsCard } from "@/components/chat/ToolCards";
import { api } from "@/lib/api/browser";
import * as auditClient from "@/lib/vehicles/auditClient";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const answer = (data: object) =>
  vi.spyOn(api, "POST").mockResolvedValue({ data, response: new Response() } as never);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
/** The card without its window. The window stays in the page when it is closed. */
function cardText() {
  const copy = screen.getByRole("article").cloneNode(true) as HTMLElement;
  copy.querySelector("dialog")!.remove();
  return copy.textContent;
}

describe("the rights card", () => {
  const TIERS = {
    first: { tier: "ShortTermRightToReject", lastDayToReject: "2027-01-10" },
    six: { tier: "SixMonthRepairOrReplace", lastDayToReject: "2026-10-01" },
    later: { tier: "BeyondSixMonths", lastDayToReject: "2015-12-01" },
  };

  async function checkRights(tier: keyof typeof TIERS, payment: string, received: string) {
    answer({ ...TIERS[tier], lastDayOfSixMonths: "2027-06-10" });
    render(<RightsCard number={1} />);
    press("Answer four questions");
    fireEvent.click(screen.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: received } });
    }
    fireEvent.click(screen.getByLabelText(payment));
    press("Check your rights");
    await screen.findByText("Who to ask");
  }

  it.each([
    ["Credit card", false],
    ["Hire purchase (HP)", true],
    ["PCP finance", true],
  ])("offers a person after an answer, paid by %s", async (payment, isOnFinance) => {
    await checkRights("first", payment, "2026-12-11");
    // On the card, and with the notes in its window.
    expect(screen.getAllByRole("heading", { name: "Talk to a person" })).toHaveLength(2);
    expect(cardText()).toContain("Is the business a member?");
    expect(cardText()!.includes("Complain to the finance company first.")).toBe(isOnFinance);
    expect(cardText()).not.toContain("Is the car on finance?");
  });

  it.each([
    [
      "the first 30 days, by card",
      "first",
      "Credit card",
      "2026-12-11",
      ["Last day for a full refund10 January 2027", "Who to askThe dealer", "sections 20 and 22."],
      ["finance company", "may have longer", "too late"],
    ],
    [
      "the first 30 days, on finance",
      "first",
      "PCP finance",
      "2026-12-11",
      [
        "Who to askThe finance company and the dealer",
        "The refund is what you have paid so far.",
        "sections 7, 20 and 22.",
      ],
      ["may have longer"],
    ],
    [
      "up to six months, on hire purchase",
      "six",
      "Hire purchase (HP)",
      "2026-09-01",
      [
        "The 30 days ended on1 October 2026",
        "Who to askThe finance company and the dealer",
        "If you asked for a repair before the 30 days ended, you may have longer.",
        "sections 7, 22 and 23.",
      ],
      ["full refund", "too late"],
    ],
    [
      "after six months, for an old purchase",
      "later",
      "Credit card",
      "2015-11-01",
      [
        "you must show that the fault was there",
        "it may be too late to go to court",
        "sections 19(14), 22 and 23.",
      ],
      ["full refund"],
    ],
  ] as const)("says enough for %s", async (_case, tier, payment, received, says, never) => {
    await checkRights(tier, payment, received);
    for (const words of says) expect(cardText()).toContain(words);
    for (const words of [...never, "must pay"]) expect(cardText()).not.toContain(words);
  });

  it("names the exact law for a private sale, without the window", () => {
    render(<RightsCard number={1} />);
    press("Answer four questions");
    fireEvent.click(screen.getByLabelText("A private seller"));
    press("Check your rights");
    press("Close");
    expect(cardText()).toContain("The dealer rules do not cover a private sale");
    expect(cardText()).toContain("only for a car from a dealer.Section 2(2)");
    expect(cardText()).toContain("Sale of Goods Act 1979, section 13");
    expect(cardText()).toContain("From the Consumer Rights Act 2015, section 2(2).");
    expect(cardText()).not.toContain("Write the letter");
  });

  it("opens the letter form, or the questions, straight from the card", async () => {
    await checkRights("first", "Credit card", "2026-12-11");
    press("Close");
    press("Write the letter");
    expect(screen.getByRole("heading", { name: "Write to the dealer" })).toHaveFocus();
    expect(screen.getByLabelText("What is wrong with the car?")).toBeInTheDocument();
    press("Close");
    fireEvent.click(screen.getAllByRole("button", { name: "Change my answers" })[0]!);
    expect(screen.getByLabelText("A dealer")).toHaveFocus();
    press("Close");
    press("View details");
    expect(screen.queryByLabelText("A dealer")).toBeNull();
  });

  it("keeps the focus on the date that the person changes, after the questions were opened twice", async () => {
    await checkRights("first", "Credit card", "2026-12-11");
    press("Close");
    const change = () =>
      fireEvent.click(screen.getAllByRole("button", { name: "Change my answers" })[0]!);
    change();
    press("Close");
    change();
    expect(screen.getByLabelText("A dealer")).toHaveFocus();
    const date = screen.getByLabelText("When did you get the car?");
    date.focus();
    fireEvent.change(date, { target: { value: "2026-12-10" } });
    expect(date).toHaveFocus();
  });

  it("takes the old answer off when an answer changes", async () => {
    await checkRights("first", "Credit card", "2026-12-11");
    fireEvent.click(screen.getAllByRole("button", { name: "Change my answers" }).at(-1)!);
    fireEvent.click(screen.getByLabelText("PCP finance"));
    expect(cardText()).not.toContain("Who to ask");
    expect(cardText()).toContain("Go on with the questions");
  });

  it("says that a check failed, also when the window is closed", async () => {
    vi.spyOn(api, "POST").mockRejectedValue(new Error("offline"));
    render(<RightsCard number={1} />);
    press("Answer four questions");
    fireEvent.click(screen.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "2026-12-11" } });
    }
    fireEvent.click(screen.getByLabelText("Credit card"));
    press("Check your rights");
    expect(cardText()).toContain("Checking your rights");
    press("Close");
    await act(async () => {});
    expect(cardText()).toContain("We could not check your dates just now.");
    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent("We could not check your dates");
  });

  it.each([
    "You have asked a lot in a short time. Wait a moment and try again.",
    "You have reached today's limit for car checks. You can check more cars after midnight.",
  ])("says on the card too that it is a limit: %s", async (limit) => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: limit },
      response: new Response(null, { status: 429 }),
    } as never);
    render(<RightsCard number={1} />);
    press("Answer four questions");
    fireEvent.click(screen.getByLabelText("A dealer"));
    for (const label of ["When did you get the car?", "When did you first notice the fault?"]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: "2026-12-11" } });
    }
    fireEvent.click(screen.getByLabelText("Credit card"));
    press("Check your rights");
    await act(async () => {});
    press("Close");
    expect(cardText()).toContain(limit);
    expect(cardText()).not.toContain("We could not check");
    expect(screen.getByRole("article").querySelector("[class*=status-danger]")).toBeNull();
    expect(screen.getAllByRole("status").at(-1)).toHaveTextContent(limit);
  });
});

describe("the quote card", () => {
  const REPORT = {
    subtotalExVatGbp: 100,
    vatAmountGbp: 20,
    totalGbp: 120,
    vatDifferenceGbp: null,
    totalDifferenceGbp: 0,
    result: "Matches",
  };

  async function checkQuote(report: object, stated: { vat?: string; total?: string }) {
    answer({ ...REPORT, ...report });
    render(<QuoteCard number={1} />);
    press("Type in the quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.change(screen.getByLabelText(/^VAT on the quote/), {
      target: { value: stated.vat ?? "" },
    });
    fireEvent.change(screen.getByLabelText(/^Total on the quote/), {
      target: { value: stated.total ?? "" },
    });
    press("Check the quote");
    await screen.findByRole("button", { name: "Write a message" });
  }

  it.each([
    [
      "a wrong total",
      { result: "WrongTotal", totalDifferenceGbp: 48 },
      { total: "168" },
      ["The total is £48.00 more than it should be", "Our total£120.00", "The quote£168.00"],
      ["rounding", "different ways"],
      "bg-status-warning/10",
    ],
    [
      "a few pence, which may be rounding",
      { result: "WrongTotal", totalDifferenceGbp: 0.05 },
      { total: "120.05" },
      ["The total is £0.05 more than it should be", "so this may only be rounding."],
      [],
      "bg-bg-tertiary",
    ],
    [
      "a penny that still matches",
      { totalDifferenceGbp: 0.01 },
      { total: "120.01" },
      ["The total is correct", "so a difference this small is normal."],
      [],
      "bg-status-success-soft",
    ],
    [
      "a wrong VAT",
      { result: "WrongVat", vatDifferenceGbp: 5, totalDifferenceGbp: null },
      { vat: "25" },
      ["The VAT is £5.00 more than it should be", "Our VAT£20.00", "The quote£25.00"],
      ["Our total"],
      "bg-status-warning/10",
    ],
    [
      "the wrong choice about VAT",
      { result: "WrongTotal", totalDifferenceGbp: -20 },
      { total: "100" },
      ["Check how the quote shows VAT", "or there is no VAT, change that choice."],
      ["less than it should be"],
      "bg-status-warning/10",
    ],
  ])("explains %s", async (_case, report, stated, says, never, panel) => {
    await checkQuote(report, stated);
    for (const words of says) expect(cardText()).toContain(words);
    for (const words of never) expect(cardText()).not.toContain(words);
    const [heading] = within(screen.getByRole("article")).getAllByRole("heading", {
      name: says[0],
    });
    expect(heading!.parentElement).toHaveClass(panel);
  });

  it("keeps the main button the same element when the result comes, for the focus to go back to", async () => {
    answer(REPORT);
    render(<QuoteCard number={1} />);
    const button = screen.getByRole("button", { name: "Type in the quote" });
    press("Type in the quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    press("Check the quote");
    await screen.findByRole("button", { name: "Write a message" });
    expect(screen.getByRole("button", { name: "View details" })).toBe(button);
  });

  it("says on the card that its answer is old, and offers no message from it", async () => {
    await checkQuote({}, {});
    expect(cardText()).not.toContain("You changed the quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "90" } });
    const how = 'Choose "Change the quote", then press "Check the quote".';
    expect(cardText()).toContain(`You changed the quote${how}The total is correct`);
    expect(screen.queryByRole("button", { name: "Write a message" })).toBeNull();
    // For a screen reader too: the old heading alone would sound like the answer to what is there now.
    const card = screen.getByRole("article");
    const said = [...card.querySelectorAll("[role=status]")].find((one) => !one.closest("dialog"));
    expect(said).toHaveTextContent(`You changed the quote. ${how}`);
  });

  it("shows a second check that runs or fails, above the old answer", async () => {
    await checkQuote({}, {});
    let refuse = () => {};
    vi.spyOn(api, "POST").mockReturnValue(
      new Promise((resolve) => {
        refuse = () =>
          resolve({ error: { error: "Too many checks." }, response: new Response(null) });
      }) as never,
    );
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "90" } });
    press("Check the quote");
    expect(cardText()).toMatch(/Checking the quote.*The total is correct/);
    await act(async () => refuse());
    // The form in the window has the reason too.
    expect(cardText().indexOf("Too many checks.")).toBeLessThan(
      cardText().indexOf("You changed the quote"),
    );
    expect(cardText()).toContain("Too many checks.");
  });

  it("offers the message once the MOT is read, and says why an MOT could not be", async () => {
    answer(REPORT);
    let fail: (error: Error) => void = () => {};
    vi.spyOn(auditClient, "fetchVehicleAudit").mockReturnValue(
      new Promise((_, reject) => (fail = reject)),
    );
    render(<QuoteCard number={1} plate="YP17KRI" />);
    press("Type in the quote");
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    press("Check the quote");
    expect(cardText()).toContain("Checking the quote");
    await act(async () => {});
    expect(cardText()).toContain("Last MOTChecking...");
    expect(cardText()).not.toContain("Write a message");
    await act(async () => fail(new auditClient.VehicleAuditError("We found no car.", 404)));
    expect(cardText()).toContain("Last MOTNot compared");
    expect(cardText()).toContain("We found no car.");
    expect(cardText()).toContain("Write a message");
  });

  it.each([
    ["a wrong total", { result: "WrongTotal", totalDifferenceGbp: 48 }, { total: "168" }, true],
    ["a wrong VAT", { result: "WrongVat", vatDifferenceGbp: 5 }, { vat: "25" }, true],
    ["a quote that adds up", {}, {}, false],
    [
      "a few pence, which may be rounding",
      { result: "WrongTotal", totalDifferenceGbp: 0.05 },
      { total: "120.05" },
      false,
    ],
  ])("offers a person after %s only when it is wrong", async (_case, report, stated, isShown) => {
    await checkQuote(report, stated);
    expect(screen.queryByRole("heading", { name: "Talk to a person" }) !== null).toBe(isShown);
    expect(cardText()!.includes("Free consumer advice")).toBe(isShown);
    expect(cardText()).not.toContain("Complain to the finance company first.");
  });

  it.each([
    ["a number plate", () => screen.getByLabelText("Number plate (optional)")],
    ["the choice about VAT", () => screen.getByLabelText("There is no VAT")],
  ])("offers to go on after only %s", (_case, field) => {
    render(<QuoteCard number={1} />);
    press("Type in the quote");
    if (_case === "a number plate") fireEvent.change(field(), { target: { value: "YP17KRI" } });
    else fireEvent.click(field());
    expect(screen.getByRole("button", { name: "Go on with the quote" })).toBeInTheDocument();
  });
});
