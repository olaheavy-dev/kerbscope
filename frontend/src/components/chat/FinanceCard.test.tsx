import { Activity } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FinanceCard } from "@/components/chat/FinanceCard";
import { api } from "@/lib/api/browser";
import type { FinanceReport } from "@/lib/finance/financeForm";
import { PCP, PCP_TYPED, STATES, type State } from "@/lib/finance/testing/reports";

const post = vi.spyOn(api, "POST");
const succeed = (data: FinanceReport) =>
  post.mockResolvedValue({ data, response: new Response() } as never);
const fail = (error: unknown) =>
  post.mockResolvedValue({ error, response: new Response() } as never);

beforeEach(() => {
  post.mockReset();
  succeed(PCP);
});
afterEach(() => vi.unstubAllGlobals());

const dialog = () => document.querySelector("dialog")!;
const inWindow = () => within(dialog());
const field = (label: string) => inWindow().getByLabelText<HTMLInputElement>(label);
const type = (typed: Partial<Record<string, string>>) => {
  for (const [label, value] of Object.entries(typed))
    fireEvent.change(field(label), { target: { value } });
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const CHECK = "Check these figures";
const TOTAL = "Total amount payable";

const flat = (text: string) => text.replace(/\s+/g, " ").trim();
/** Each block's text on its own, without what an (i) button holds. */
function textOf(part: Element): string {
  const copy = part.cloneNode(true) as Element;
  copy.querySelectorAll("[popover], dialog, .sr-only").forEach((hidden) => hidden.remove());
  copy.querySelectorAll("p, li, dt, dd, th, td, h2, h3, div, .block").forEach((each) => {
    each.prepend(" ");
    each.append(" ");
  });
  return flat(copy.textContent);
}
const cardText = () => textOf(screen.getByRole("article"));
const answerText = () => textOf(dialog().querySelector('[data-part="result"]')!);
const amounts = (text: string) => text.match(/£[\d,]+(?:\.\d+)?/g) ?? [];

async function answer({ typed, report }: State) {
  succeed(report);
  render(<FinanceCard number={1} />);
  press("Type in the figures");
  type(typed);
  press(CHECK);
  await inWindow().findByText("How the total is made");
}

describe("the drawings", () => {
  const start = () => document.querySelector("article > div > [data-drawing]");
  const road = () => document.querySelector("[data-road]");
  const all = (name: string) => [...document.querySelectorAll<HTMLElement>(`[${name}]`)];

  it("shows the signs only while the form is empty", () => {
    render(<FinanceCard number={1} />);
    expect(start()).toHaveAttribute("aria-hidden", "true");
    expect(road()).toBeNull();
    press("Type in the figures");
    type({ Deposit: "2,000" });
    expect(start()).toBeNull();
    type({ Deposit: "" });
    expect(start()).not.toBeNull();
  });

  it("draws the answer as a road that a screen reader skips, and that adds no words", async () => {
    await answer(STATES["missed-payments"]);
    expect(start()).toBeNull();
    expect(road()).toHaveAttribute("aria-hidden", "true");
    expect(road()).toHaveTextContent(/^$/);
    expect(all("data-stretch").map(({ dataset }) => dataset.stretch)).toEqual([
      "deposit",
      "monthly",
      "end",
    ]);
    // 22 payments of 48 are made. The two that were missed are not paid.
    expect(all("data-paid").map(({ style }) => Math.round(parseFloat(style.width)))).toEqual([
      100, 46, 0,
    ]);
  });

  it("has no road for a wait, a wrong figure or a failure", async () => {
    fail({});
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    await waitFor(() => expect(cardText()).toContain("We could not check the figures"));
    expect(start()).toBeNull();
    expect(road()).toBeNull();
    type({ Deposit: "-1" });
    press(CHECK);
    await waitFor(() => expect(cardText()).toContain("It cannot be right"));
    expect(road()).toBeNull();
  });
});

describe("where the figures come from", () => {
  // Figures that no sum can give: none follows from what was typed, or from another one.
  const odd = (seed: number): FinanceReport => {
    let next = seed;
    const money = () => (next = (next * 7919 + 104_729) % 900_001) + 0.37;
    return {
      depositGbp: money(),
      dealerContributionGbp: money(),
      depositWithContributionGbp: money(),
      monthlyPaymentGbp: money(),
      numberOfPayments: 48,
      totalMonthlyPaymentsGbp: money(),
      balloonPaymentGbp: money(),
      feeAtEndGbp: money(),
      totalPayableGbp: money(),
      paidByYouGbp: money(),
      cashPriceGbp: money(),
      aboveCashPriceGbp: money(),
      halfway: {
        amountGbp: money(),
        reachedWithPayment: seed % 3 === 0 ? null : 31,
        shortAfterAllPaymentsGbp: money(),
      },
      earlyEnd: {
        paymentsStillToFallDue: seed % 5 !== 0,
        paymentsMade: seed % 2 === 0 ? 0 : 22,
        paymentsMissed: seed % 4 < 2 ? 0 : 2,
        paidSoFarGbp: money(),
        missedPaymentsGbp: money(),
        toReachHalfGbp: money(),
        mayOweGbp: money(),
      },
      totalIfPcpHandedBackGbp: money(),
      printedTotal: {
        totalGbp: money(),
        differenceGbp: money() * (seed % 2 ? 1 : -1),
        halfGbp: money(),
      },
    };
  };
  const all = (part: object): number[] =>
    Object.values(part).flatMap((value) =>
      typeof value === "number" ? [value] : value && typeof value === "object" ? all(value) : [],
    );

  it.each(Array.from({ length: 24 }, (_, index) => index + 1))(
    "shows only the API's figures and what was typed, for answer %i",
    async (seed) => {
      const report = odd(seed);
      await answer({ typed: { ...PCP_TYPED, "Extras you can refuse": "360.40" }, report });
      const given = new Set([
        "£360.40",
        ...all(report).map((value) =>
          Math.abs(value).toLocaleString("en-GB", {
            style: "currency",
            currency: "GBP",
            minimumFractionDigits: 2,
          }),
        ),
      ]);
      const label = dialog().querySelector('[role="img"]')!.getAttribute("aria-label")!;
      const shown = amounts([cardText(), answerText(), label].join(" "));
      expect(shown.length).toBeGreaterThan(15);
      expect(shown.filter((amount) => !given.has(amount))).toEqual([]);
      // The total is the API's, and not the sum of the rows above it.
      expect(cardText()).toContain(
        `£${report.totalPayableGbp.toLocaleString("en-GB")} total amount`,
      );
    },
  );

  it("sends the exact text of each figure, and leaves the APR, the extras and empty fields out", async () => {
    await answer({
      typed: {
        Deposit: "£2,000",
        "Monthly payment": "295.10",
        "Number of monthly payments": "48",
        "Final balloon payment": "6 500",
        APR: "11.9%",
        "Extras you can refuse": "360",
      },
      report: PCP,
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/v1/finance/check", {
      body: {
        depositGbp: "2000",
        monthlyPaymentGbp: "295.10",
        numberOfPayments: "48",
        balloonPaymentGbp: "6500",
      },
      signal: expect.any(AbortSignal),
    });
  });
});

describe("each answer", () => {
  const LOSE = "You lose this right if the finance company ends the agreement first.";
  const HAND_BACK = "If you hand the car back at the end of a PCP";
  const cases: Record<keyof typeof STATES, { card: string[]; window: string[]; never: string[] }> =
    {
      pcp: {
        card: [
          "Your finance check £23,170 total amount payable £22,670 from you and £500 from the dealer. The total is £5,170 above the car's cash price of £18,000.",
          "Deposit £2,500 With £500 from the dealer",
          "Monthly payments £14,160 48 payments of £295",
          "Final balloon payment £6,500 And a fee of £10 at the end",
          "Halfway point £11,585 Reached with payment 31 of 48 Matters if you end the agreement early",
          "This is not financial advice.",
        ],
        window: [
          "The offer says 11.9% APR.",
          "Dealer contribution Part of the deposit £500",
          "Monthly payments 48 × £295 £14,160",
          "Total £23,170",
          "Same as the total on your agreement Both are £23,170.",
          "Extras you can refuse Not in the total £360",
          "After the deposit: £2,500",
          "You reach it with payment 31 of 48.",
          "Any missed payments are still due.",
          LOSE,
          `${HAND_BACK} Total without the balloon payment and the fee at the end £16,660`,
          "£500 of this total is from the dealer. Check the agreement for charges for extra miles and for damage, and for whether the fee is still due. This figure does not include them.",
          "This is not financial advice. We check the sums. We do not say if a deal is good or bad.",
        ],
        never: ["If you end it now"],
      },
      "hire-purchase": {
        card: ["£16,630 total amount payable", "Fee at the end £10 In the total", "£8,315"],
        window: ["You reach it with payment 22 of 48."],
        never: [HAND_BACK, "£0", "Final balloon payment", "from the dealer"],
      },
      "no-car-price": {
        card: ["£22,670 from you and £500 from the dealer. Deposit"],
        window: ["Add the car's cash price to see how much the total is above it."],
        never: [
          "above the car's cash price of",
          "your agreement is different",
          "Same as the total",
        ],
      },
      "totals-differ": {
        card: ["The total on your agreement is different It says £23,420."],
        window: [
          "It says £23,420. Our sum is £23,160, which is £260 less. Look for a fee or a payment that is not in the form, or ask the finance company. Half of the agreement's total is £11,710.",
          "Total without the balloon payment £16,660",
          "for extra miles and for damage. This figure",
        ],
        never: ["Same as the total", "fee at the end"],
      },
      "halfway-reached": {
        card: ["£23,170"],
        window: [
          "Paid so far: £11,645",
          "You have reached the halfway point If you end it now, there is nothing more to pay up to half.",
          LOSE,
        ],
        never: ["If you end it now, you may owe", "You reach it with"],
      },
      "missed-payments": {
        card: [
          "With 2 missed payments",
          "If you end it now, you may owe £2,595 £590 of it is missed payments. You lose the right to end it if the finance company ends the agreement first.",
        ],
        window: [
          "If you end it now, you may owe £2,595 2 missed payments, still due £590 To reach the halfway point £2,005 Together £2,595 You lose this right",
        ],
        never: ["Any missed payments are still due."],
      },
      "all-paid": {
        card: ["£16,630"],
        window: ["Paid so far: £16,620", LOSE],
        never: ["If you end it now", HAND_BACK, "You have reached the halfway point"],
      },
    };

  it.each(Object.entries(cases))("%s", async (name, { card, window, never }) => {
    await answer(STATES[name as keyof typeof STATES]);
    for (const words of card) expect(cardText()).toContain(words);
    for (const words of window) expect(answerText()).toContain(words);
    for (const words of never) expect(`${cardText()} ${answerText()}`).not.toContain(words);
    // Section 100(1) lets an agreement set less than half. With nothing left to end, nobody may owe that.
    const smaller = "which is half of the total price. Your agreement may set a smaller amount.";
    expect(answerText().includes(smaller)).toBe(name !== "all-paid");
    expect(cardText()).not.toContain("smaller amount");
    // A rule about losing the right stands in the window once.
    expect(answerText().split(LOSE)).toHaveLength(2);
    // The hand-back figure has no place outside its own heading, and none on the card.
    const handedBack = answerText().split(HAND_BACK);
    expect(cardText()).not.toMatch(/£16,660|hand the car back/i);
    expect(handedBack[0]).not.toContain("£16,660");
  });

  it.each([
    ["pcp", ["Same as the total on your agreement"]],
    ["no-car-price", []],
    ["totals-differ", []],
    [
      "halfway-reached",
      ["Same as the total on your agreement", "You have reached the halfway point"],
    ],
    ["missed-payments", ["Same as the total on your agreement"]],
  ] as const)("is green only for what is checked and good: %s", async (name, titles) => {
    await answer(STATES[name]);
    const green = [...document.querySelectorAll(".bg-status-success-soft p:first-child")];
    expect(green.map(({ textContent }) => textContent)).toEqual(titles);
  });

  it("says one payment, not one payments", async () => {
    await answer({ typed: PCP_TYPED, report: { ...PCP, numberOfPayments: 1 } });
    expect(screen.getAllByText("1 payment of £295").length).toBeGreaterThan(0);
    expect(screen.queryByText(/^1 payments/)).toBeNull();
  });

  it("says when the deposit reaches half, and when no monthly payment does", async () => {
    const half = (reachedWithPayment: number | null, shortAfterAllPaymentsGbp = 0) => ({
      ...PCP,
      halfway: { amountGbp: 9000, reachedWithPayment, shortAfterAllPaymentsGbp },
    });
    await answer({ typed: PCP_TYPED, report: half(0) });
    expect(cardText()).toContain("Reached with the deposit");
    expect(answerText()).toContain("The deposit already reaches the halfway point.");
    succeed(half(null, 1250.5));
    press(CHECK);
    await waitFor(() =>
      expect(cardText()).toContain("£1,250.50 more than the deposit and all 48 monthly payments"),
    );
    expect(answerText()).toContain(
      "The deposit and all 48 monthly payments stop £1,250.50 before it.",
    );
  });

  it("says one monthly payment, when it does not reach half", async () => {
    const halfway = { amountGbp: 9000, reachedWithPayment: null, shortAfterAllPaymentsGbp: 1250.5 };
    await answer({ typed: PCP_TYPED, report: { ...PCP, numberOfPayments: 1, halfway } });
    expect(cardText()).toContain("£1,250.50 more than the deposit and the monthly payment");
    expect(answerText()).toContain("The deposit and the monthly payment stop £1,250.50 before it.");
    expect(cardText() + answerText()).not.toMatch(/1 (monthly )?payments/);
  });

  it.each([
    ["halfway-reached", "£11,645"],
    ["missed-payments", "£8,990"],
    ["all-paid", "£16,620"],
  ] as const)("says on the card how much is paid, as in the window: %s", async (name, paid) => {
    await answer(STATES[name]);
    const words = `Paid so far: ${paid}`;
    expect(cardText()).toMatch(new RegExp(`Halfway point £[\\d,]+ ${words} Reached`));
    expect(dialog()).toHaveTextContent(words);
  });

  it("adds nothing to the card before the first payment", async () => {
    await answer(STATES.pcp);
    expect(dialog()).toHaveTextContent("After the deposit: £2,500");
    expect(cardText()).not.toMatch(/Paid so far|After the deposit/);
  });

  it("says below, or the same, for a total that is not above the cash price", async () => {
    await answer({ typed: PCP_TYPED, report: { ...PCP, aboveCashPriceGbp: -30 } });
    expect(cardText()).toContain("The total is £30 below the car's cash price of £18,000.");
    succeed({ ...PCP, aboveCashPriceGbp: 0 });
    press(CHECK);
    await waitFor(() =>
      expect(cardText()).toContain("The total is the same as the car's cash price."),
    );
  });
});

describe("before there is an answer", () => {
  it("starts with a short card, and says in the window what it needs", () => {
    render(<FinanceCard number={1} />);
    expect(cardText()).toBe(
      "Check a finance offer PCP or hire purchase. You do not need a number plate. The total amount payable, and how much it is above the car's price Our sum beside the total on your agreement The halfway point, and what you may owe if you end early Type in the figures This is not financial advice. We check the sums. We do not say if a deal is good or bad.",
    );
    press("Type in the figures");
    expect(dialog()).toHaveAccessibleName("Check a finance offer");
    expect(answerText()).toContain(
      "Your answer shows here We need four figures: the deposit, the monthly payment, the number of payments and the final balloon payment.",
    );
  });

  it("names what is missing, on the card too, and asks the API for nothing", () => {
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type({ Deposit: "2,000", "Monthly payment": "295" });
    // Also when the person closes the window without pressing the button.
    expect(cardText()).toContain(
      "Finance check, not finished Still to add: the number of payments and the final balloon payment (0 if there is none).",
    );
    press(CHECK);
    expect(answerText()).toContain(
      'Two figures to add The number of payments The final balloon payment (0 if there is none) Then press "Check these figures".',
    );
    expect(post).not.toHaveBeenCalled();
    type({ "Number of monthly payments": "48" });
    expect(answerText()).toContain("One figure to add The final balloon payment");
    press("Close");
    press("Add the figures");
    expect(field("Final balloon payment")).toHaveFocus();
  });

  it("refuses what is not clear, next to its field, and gives no answer", async () => {
    await answer(STATES.pcp);
    post.mockClear();
    type({ "Monthly payment": "-295", "Number of monthly payments": "48.5", APR: "a lot" });
    press(CHECK);
    expect(post).not.toHaveBeenCalled();
    expect(field("Monthly payment")).toHaveFocus();
    expect(field("Monthly payment")).toBeInvalid();
    expect(field("Monthly payment")).toHaveAccessibleDescription(
      "Enter an amount of 0 or more, such as 295 or 295.50.",
    );
    expect(field("Number of monthly payments")).toHaveAccessibleDescription(
      "Enter a whole number, such as 48.",
    );
    expect(field("APR")).toHaveAccessibleDescription("Enter a percentage, such as 11.9.");
    expect(answerText()).toContain("Check 3 figures Monthly payment: Enter an amount");
    expect(cardText()).toContain("They cannot be right, so we have no total yet.");
    // The earlier answer is gone.
    expect(amounts(cardText() + answerText())).toEqual([]);
    type({ "Number of monthly payments": "0" });
    press(CHECK);
    expect(field("Number of monthly payments")).toHaveAccessibleDescription(
      "Enter at least 1 payment.",
    );
    type({ "Number of monthly payments": "48", APR: "" });
    expect(cardText()).toContain("Check one figure It cannot be right");
  });

  it("shows the API's words next to the field that it names", async () => {
    const words = "Payments made and missed come to 60, but the agreement has 48.";
    fail({ status: 400, errors: { PaymentsMissed: [words] } });
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type({ ...PCP_TYPED, "Monthly payments made": "58", "Monthly payments missed": "2" });
    press(CHECK);
    await waitFor(() =>
      expect(field("Monthly payments missed")).toHaveAccessibleDescription(words),
    );
    expect(field("Monthly payments missed")).toHaveFocus();
    expect(answerText()).toContain(`Check one figure Monthly payments missed: ${words}`);
    // The other count can put it right.
    type({ "Monthly payments made": "8" });
    expect(field("Monthly payments missed")).toBeValid();
  });

  it("uses the same words as the API for a wrong figure", () => {
    const code = readFileSync(
      join(process.cwd(), "../backend/src/Kerbscope.Core/Verifiers/FinanceCheck.cs"),
      "utf8",
    );
    const page = readFileSync(join(process.cwd(), "src/lib/finance/financeForm.ts"), "utf8");
    for (const words of [
      "Enter a whole number, such as 48.",
      "Enter an amount of 0 or more, such as 295 or 295.50.",
      "Enter at least 1 payment.",
    ]) {
      expect(code).toContain(words);
      expect(page).toContain(words);
    }
  });
});

const FAILED_WORDS =
  "We could not check the figures. Your figures are still in the form. Try again in a moment.";

describe("a check that takes time or does not work", () => {
  it("shows the wait on the card and in the window, and asks once", async () => {
    let finish: (value: unknown) => void = () => {};
    post.mockReturnValue(new Promise((resolve) => (finish = resolve)) as never);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    press(CHECK);
    expect(post).toHaveBeenCalledTimes(1);
    for (const text of [cardText(), answerText()])
      expect(text).toContain("Checking your figures The total, and the halfway point.");
    finish({ data: PCP, response: new Response() });
    await inWindow().findByText("How the total is made");
    expect(dialog().querySelector('[data-part="result"]')).toHaveFocus();
  });

  it("keeps every typed figure after an error, and tries again", async () => {
    post.mockRejectedValue(new Error("offline"));
    const typed = { ...STATES["missed-payments"].typed, "Extras you can refuse": "£ 360" };
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(typed);
    press(CHECK);
    await waitFor(() =>
      expect(answerText()).toContain(
        "We could not check the figures Your figures are still in the form. Try again in a moment.",
      ),
    );
    for (const [label, value] of Object.entries(typed)) expect(field(label)).toHaveValue(value);
    expect(cardText()).toContain(
      "We could not check the figures Your figures are still in the form.",
    );
    press("Close");
    succeed(PCP);
    fireEvent.click(within(screen.getByRole("article")).getByRole("button", { name: "Try again" }));
    expect(dialog()).toHaveAttribute("open");
    await waitFor(() => expect(cardText()).toContain("£23,170 total amount payable"));
  });

  it("shows the reference of a fault under the message, and not after a good try", async () => {
    const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
    fail({ title: "Something went wrong", status: 500, traceId });
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    expect((await inWindow().findByText(traceId)).closest("p")).toHaveTextContent(
      `Reference ${traceId}`,
    );
    // The shared error box (#513), with nothing red but the triangle.
    expect(dialog().querySelector("[data-drawing] .stroke-scene-red")).not.toBeNull();
    expect(inWindow().getByRole("button", { name: "Copy the reference" })).toBeEnabled();
    // The card stays short.
    expect(cardText()).not.toContain(traceId);
    succeed(PCP);
    fireEvent.click(inWindow().getByRole("button", { name: "Try again" }));
    await inWindow().findByText("How the total is made");
    expect(inWindow().queryByText(/Reference/)).toBeNull();
  });

  /** Presses the button, does `meanwhile`, and lets the check fail. */
  async function heardAfter(meanwhile: () => void) {
    let finish: (answer: unknown) => void;
    post.mockReturnValue(new Promise((resolve) => (finish = resolve)) as never);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    const button = inWindow().getByRole("button", { name: CHECK });
    button.focus();
    fireEvent.click(button);
    meanwhile();
    finish!({ error: { status: 500 }, response: new Response(null, { status: 500 }) });
    await inWindow().findByText("We could not check the figures");
    const area = dialog().querySelector<HTMLElement>('[data-part="result"]')!;
    return area;
  }

  it("says a failure through the focus, and then not a second time", async () => {
    const area = await heardAfter(() => {});
    await waitFor(() => expect(area).toHaveFocus());
    expect(area).toHaveAccessibleName(FAILED_WORDS);
    expect(within(area).getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    ["changed a figure", () => type({ Deposit: "1,500" })],
    ["went to another field", () => field("Deposit").focus()],
  ])("says a failure aloud when the person %s, because the focus stays", async (_, meanwhile) => {
    const area = await heardAfter(meanwhile);
    await waitFor(() => expect(within(area).getByRole("status")).toHaveTextContent(FAILED_WORDS));
    expect(area).not.toHaveFocus();
    // A new try starts again with the wait.
    fireEvent.click(inWindow().getByRole("button", { name: /^Try again/ }));
    expect(within(area).getByRole("status")).toHaveTextContent("Checking your figures");
  });

  it("says when the visitor asked too much in a short time", async () => {
    const busy = "You have asked a lot in a short time. Wait a moment and try again.";
    fail({ error: busy });
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    // The approved words, in their order.
    const words = `We could not check the figures. Your figures are still in the form. ${busy}`;
    await waitFor(() => expect(answerText()).toContain(words));
    // A limit is no failure, so nothing is red, in the window or on the card (#514).
    expect(cardText()).toContain(words);
    expect(document.querySelector("article [class*=status-danger]")).toBeNull();
    expect(document.querySelector("[data-drawing]")).toBeNull();
    // A person who hears the page gets the words of the card.
    press("Close");
    expect(within(screen.getByRole("article")).getByRole("status")).toHaveTextContent(words);
  });

  it("says no more than the card when the API gives another reason", async () => {
    const reason = "Something that we do not know.";
    fail({ error: reason });
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    await waitFor(() => expect(answerText()).toContain(reason));
    press("Close");
    expect(cardText()).toContain("We could not check the figures");
    expect(cardText()).not.toContain(reason);
  });

  it("does not wait for ever after the person left the page", async () => {
    let signal: AbortSignal | undefined;
    post.mockImplementation(((_: string, options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => {});
    }) as never);
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <FinanceCard number={1} />
      </Activity>
    );
    const { rerender } = render(page("visible"));
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    rerender(page("hidden"));
    rerender(page("visible"));
    expect(signal!.aborted).toBe(true);
    expect(cardText()).toContain("We could not check the figures");
    expect(field("Deposit")).toHaveValue("2,000");
  });
});

describe("a figure that changes after the answer", () => {
  const CHANGED = 'You changed a figure Press "Check these figures" for a new answer.';
  /** The button to check with is in the window, so the card names the way to it. */
  const CHANGED_CARD =
    'You changed a figure Choose "Change the figures", then press "Check these figures".';

  it.each(Object.keys(STATES.pcp.typed))(
    "says so on the card and in the window, for %s",
    async (label) => {
      await answer(STATES.pcp);
      expect(cardText() + answerText()).not.toContain("You changed a figure");
      type({ [label]: "77" });
      expect(cardText()).toContain(CHANGED_CARD);
      expect(answerText().startsWith(CHANGED)).toBe(true);
      // Nothing is worked out until the person asks.
      expect(post).toHaveBeenCalledTimes(1);
      type({ [label]: STATES.pcp.typed[label as keyof typeof STATES.pcp.typed] });
      expect(cardText() + answerText()).not.toContain("You changed a figure");
    },
  );

  it("keeps the old APR and extras with the old answer", async () => {
    await answer(STATES.pcp);
    type({ APR: "5", "Extras you can refuse": "99" });
    expect(answerText()).toContain("The offer says 11.9% APR.");
    expect(answerText()).not.toContain("£99");
  });

  it("marks an answer that arrives after a change", async () => {
    let finish: (value: unknown) => void = () => {};
    post.mockReturnValue(new Promise((resolve) => (finish = resolve)) as never);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    field("Deposit").focus();
    type({ Deposit: "3,000" });
    finish({ data: PCP, response: new Response() });
    await inWindow().findByText("How the total is made");
    expect(cardText()).toContain(CHANGED_CARD);
    expect(answerText()).toContain(CHANGED);
    expect(field("Deposit")).toHaveFocus();
  });

  it("drops the first answer when a second check began before it came", async () => {
    const finish: ((value: unknown) => void)[] = [];
    post.mockImplementation((() => new Promise((resolve) => finish.push(resolve))) as never);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    type({ Deposit: "3,000" });
    press(CHECK);
    expect(post).toHaveBeenCalledTimes(2);
    finish[1]!({ data: { ...PCP, totalPayableGbp: 24170 }, response: new Response() });
    await waitFor(() => expect(cardText()).toContain("£24,170 total amount payable"));
    await act(async () => finish[0]!({ data: PCP, response: new Response() }));
    expect(cardText()).toContain("£24,170 total amount payable");
    expect(cardText()).not.toContain("You changed a figure");
  });

  it("drops the answer when the person pressed Clear while a check was running", async () => {
    let finish!: (value: unknown) => void;
    post.mockImplementation((() => new Promise((resolve) => (finish = resolve))) as never);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    type(PCP_TYPED);
    press(CHECK);
    expect(answerText()).toContain("Checking your figures");
    press("Clear");
    await act(async () => finish({ data: PCP, response: new Response() }));
    expect(field("Deposit")).toHaveValue("");
    expect(answerText()).toContain("Your answer shows here");
    expect(amounts(cardText() + answerText())).toEqual([]);
  });

  it("names the answer area after its heading, for a person who hears the page", async () => {
    const area = () => dialog().querySelector('[data-part="result"]')!;
    const expectName = (name: string) => {
      expect(area()).toHaveAttribute("role", "group");
      expect(area()).toHaveAccessibleName(name);
      expect(answerText()).toContain(name);
    };
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    expectName("Your answer shows here");
    type({ Deposit: "2,000" });
    press(CHECK);
    expectName("Three figures to add");
    type({ ...PCP_TYPED, Deposit: "-1" });
    press(CHECK);
    expectName("Check one figure");
    type(PCP_TYPED);
    fail({});
    press(CHECK);
    expectName("Checking your figures");
    await inWindow().findByText("We could not check the figures");
    // The focus goes there, so its name says all of it.
    expect(area()).toHaveAccessibleName(FAILED_WORDS);
    succeed(PCP);
    fireEvent.click(inWindow().getByRole("button", { name: "Try again" }));
    await inWindow().findByText("How the total is made");
    expectName("Total amount payable £23,170");
  });

  it("clears the form and the answer together", async () => {
    await answer(STATES.pcp);
    press("Clear");
    for (const label of Object.keys(STATES.pcp.typed)) expect(field(label)).toHaveValue("");
    expect(answerText()).toContain("Your answer shows here");
    expect(cardText()).toContain("Type in the figures");
    expect(amounts(cardText() + answerText())).toEqual([]);
  });
});

it("opens the window at the answer, or at the form, from the card", async () => {
  await answer(STATES.pcp);
  press("Close");
  press("View details");
  expect(dialog().querySelector('[data-part="result"]')).toHaveFocus();
  press("Close");
  press("Change the figures");
  expect(dialog()).toHaveAttribute("open");
  expect(field(TOTAL)).toHaveValue("23,170");
});

it("links the part about ending early to sections 99 and 100 of the Act", async () => {
  await answer(STATES.pcp);
  for (const section of ["99", "100"])
    expect(
      inWindow().getByRole("link", { name: new RegExp(`^section ${section}\\b`) }),
    ).toHaveAttribute("href", `https://www.legislation.gov.uk/ukpga/1974/39/section/${section}`);
});

it("explains each finance word behind its button, with the source", () => {
  render(<FinanceCard number={1} />);
  press("Type in the figures");
  const about = (name: string) => {
    const button = inWindow().getByRole("button", { name: `About: ${name}` });
    return document.getElementById(button.getAttribute("aria-describedby")!)!;
  };
  const explained: Record<string, [string, string]> = {
    "Dealer contribution": ["Money from the dealer or lender towards your deposit.", "section/189"],
    "Final balloon payment": ["One larger payment at the end.", "gov.uk"],
    "Fee at the end": ["If you paid a fee at the start, add it to the deposit.", "section/189"],
    [TOTAL]: ["The agreement must state this total.", "2010/1014/schedule/1"],
    APR: ["The annual percentage rate of charge", "2010/1014/regulation/1"],
  };
  for (const [name, [words, source]] of Object.entries(explained)) {
    expect(about(name)).toHaveTextContent(words);
    expect(within(about(name)).getByRole("link", { hidden: true })).toHaveAttribute(
      "href",
      expect.stringContaining(source),
    );
  }
});

it("puts the typed figures in no address, storage or log", async () => {
  const lines = (["log", "info", "warn", "error", "debug"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => {}),
  );
  const address = window.location.href;
  localStorage.clear();
  sessionStorage.clear();
  await answer({ typed: { ...PCP_TYPED, Deposit: "7391.17" }, report: PCP });
  press("Close");
  expect(window.location.href).toBe(address);
  expect(JSON.stringify(window.history.state)).not.toContain("7391");
  expect(localStorage.length + sessionStorage.length).toBe(0);
  for (const line of lines) {
    expect(line).not.toHaveBeenCalled();
    line.mockRestore();
  }
  // A form with names could put them there, before the page is ready.
  expect(dialog().querySelectorAll("input[name]")).toHaveLength(0);
});
