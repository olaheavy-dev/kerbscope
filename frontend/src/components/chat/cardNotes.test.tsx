import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FinanceCard } from "@/components/chat/FinanceCard";
import { QuoteCard } from "@/components/chat/ToolCards";
import { api } from "@/lib/api/browser";
import { PCP, PCP_TYPED } from "@/lib/finance/testing/reports";

afterEach(() => vi.restoreAllMocks());

const answer = (data: object) =>
  vi.spyOn(api, "POST").mockResolvedValue({ data, response: new Response() } as never);
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const dialog = () => document.querySelector("dialog")!;
const type = (label: string, value: string) =>
  fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });

/** The button with this name on the card itself, and not in its window. */
const onCard = (name: string) =>
  within(screen.getByRole("article"))
    .queryAllByRole("button", { name })
    .find((button) => !button.closest("dialog"));

/** The buttons that the card names in its words, in their order. */
function namedOnCard(): string[] {
  const copy = screen.getByRole("article").cloneNode(true) as HTMLElement;
  copy.querySelectorAll("dialog, [popover], .sr-only").forEach((hidden) => hidden.remove());
  return [...copy.textContent.matchAll(/"([^"]+)"/g)].map(([, name]) => name!);
}

const CARDS = {
  finance: async () => {
    answer(PCP);
    render(<FinanceCard number={1} />);
    press("Type in the figures");
    for (const [label, value] of Object.entries(PCP_TYPED)) type(label, value);
    press("Check these figures");
    await within(dialog()).findByText("How the total is made");
    type("Deposit", "3,000");
  },
  quote: async () => {
    answer({
      subtotalExVatGbp: 100,
      vatAmountGbp: 20,
      totalGbp: 120,
      vatDifferenceGbp: null,
      totalDifferenceGbp: null,
      result: "NoTotalGiven",
    });
    render(<QuoteCard number={1} />);
    press("Type in the quote");
    type("Price, in pounds", "100");
    press("Check the quote");
    await screen.findByRole("button", { name: "View details" });
    type("Price, in pounds", "90");
  },
};

describe.each(Object.entries(CARDS))("the %s card with an old answer", (_, showOldAnswer) => {
  it("names only buttons that a person can find", async () => {
    await showOldAnswer();
    press("Close");
    expect(dialog()).not.toHaveAttribute("open");
    const names = namedOnCard();
    expect(names).not.toEqual([]);
    for (const name of names) {
      const button = onCard(name);
      // One that is not on the card is in the window that the button before it opened.
      if (button) fireEvent.click(button);
      else {
        expect(dialog(), name).toHaveAttribute("open");
        expect(within(dialog()).getByRole("button", { name })).toBeVisible();
      }
    }
  });

  it("offers nothing to copy or send from the old figures", async () => {
    await showOldAnswer();
    const buttons = within(screen.getByRole("article"))
      .getAllByRole("button")
      .filter((button) => !button.closest("dialog"));
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons)
      expect(button).not.toHaveAccessibleName(/copy|send|share|save|message|letter|email/i);
  });
});
