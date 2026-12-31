import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { FinanceCard } from "@/components/chat/FinanceCard";
import { QuoteCard, RightsCard } from "@/components/chat/ToolCards";
import { api } from "@/lib/api/browser";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

afterEach(() => vi.restoreAllMocks());

const drawing = () => document.querySelector("[data-drawing]");
const CHECKS =
  "You have reached today's limit for car checks. You can check more cars after midnight.";
const FIRST =
  "You can ask the dealer for a free repair within six months of the day that you got the car.";
const REST =
  "Keep the messages, e.g. The ones with a date.\nThe cost can be £1.50 or more, as s.75 says.";

function answer(change: object = {}) {
  const result = {
    runId: "run-1",
    handoff: { toAgentId: "consumer-rights-specialist" },
    status: "Completed",
    summary: "A dealer must sell a car that is of satisfactory quality.",
    effectiveTools: [],
    toolReceipts: [],
    citations: [],
    events: [],
    draftLetter: null,
    ...change,
  } as unknown as AgentRunResult;
  render(
    <AssistantAnswer
      question="What are my rights?"
      result={result}
      busy={false}
      onChoose={() => {}}
      onRetry={() => {}}
    />,
  );
  return screen.getByRole("article", { name: "Answer" });
}
const panel = () => document.querySelector(".bg-accent-soft");

describe("the card before a check", () => {
  it.each([
    ["quote", QuoteCard, "Type in the quote"],
    ["rights", RightsCard, "Answer four questions"],
    ["finance", FinanceCard, "Type in the figures"],
  ] as const)("shows its drawing, which a screen reader skips: %s", (_, Card, button) => {
    render(<Card number={1} />);
    expect(drawing()).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button", { name: button })).toBeEnabled();
  });

  it("has no drawing beside a result, and keeps its window", async () => {
    render(<RightsCard number={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Answer four questions" }));
    const window = document.querySelector("dialog");
    fireEvent.click(screen.getByLabelText("A private seller"));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Check your rights" })),
    );
    expect(drawing()).toBeNull();
    // The same element, so nothing that was typed in it is lost.
    expect(document.querySelector("dialog")).toBe(window);
  });

  it("says a limit in one line, not in red", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: "You have asked a lot in a short time. Wait a moment and try again." },
      response: Response.json({}, { status: 429 }),
    } as never);
    render(<QuoteCard number={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Type in the quote" }));
    fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
    fireEvent.click(screen.getByLabelText("There is no VAT"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Check the quote" })));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You have asked a lot in a short time. Wait a moment");
    expect(alert.closest("[class*=status-danger]")).toBeNull();
  });

  it.each([
    ["a limit", "You have asked a lot in a short time. Wait a moment and try again.", false],
    ["an error", "The quote has too many lines.", true],
  ])(
    "keeps the old answer without the drawing after %s on a second check",
    async (_, said, isRed) => {
      const post = vi.spyOn(api, "POST").mockResolvedValue({
        data: {
          subtotalExVatGbp: 100,
          vatAmountGbp: 0,
          totalGbp: 100,
          vatDifferenceGbp: null,
          totalDifferenceGbp: null,
          result: "NoTotalGiven",
        },
        response: Response.json({}),
      } as never);
      render(<QuoteCard number={1} />);
      fireEvent.click(screen.getByRole("button", { name: "Type in the quote" }));
      const check = () =>
        act(async () => fireEvent.click(screen.getByRole("button", { name: "Check the quote" })));
      fireEvent.click(screen.getByLabelText("There is no VAT"));
      fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "100" } });
      await check();
      expect(drawing()).toBeNull();

      post.mockResolvedValue({
        error: { error: said },
        response: Response.json({}, { status: 429 }),
      } as never);
      fireEvent.change(screen.getByLabelText("Price, in pounds"), { target: { value: "150" } });
      await check();
      expect(drawing()).toBeNull();

      // In the window, and in the card outside it: what happened, then the mark, then the old total.
      const window = document.querySelector("dialog")!.textContent;
      const all = screen.getByRole("article", { name: "Garage quote" }).textContent;
      for (const words of [window, all.replace(window, "")]) {
        const places = [said, "You changed the quote", "£100.00"].map((part) =>
          words.indexOf(part),
        );
        expect(places).not.toContain(-1);
        expect(places).toEqual(places.toSorted((one, other) => one - other));
      }
      expect(screen.queryByRole("button", { name: "Write a message" })).toBeNull();
      const isShownRed = [...document.querySelectorAll("p[class*=text-status-danger]")].some(
        ({ textContent }) => textContent === said,
      );
      expect(isShownRed).toBe(isRed);
    },
  );
});

describe("an answer in words", () => {
  it("is on the blue panel, all of it large when it is short", () => {
    const card = answer();
    expect(panel()!.querySelectorAll("p")).toHaveLength(1);
    expect(panel()!.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(card).toHaveTextContent("A dealer must sell a car that is of satisfactory quality.");
  });

  it("shows only the first sentence of a long one large, and keeps every word", () => {
    answer({ summary: `${FIRST} ${REST}` });
    const [lead, rest] = panel()!.querySelectorAll("p");
    expect(lead!.textContent).toBe(FIRST);
    expect(rest!.textContent).toBe(REST);
    expect(rest).not.toHaveClass("font-semibold");
  });

  it("puts each source in a small line, and only the first text has a large sentence", () => {
    const source = "CRA 2015 s.9 [OGL-3.0] (Satisfactory quality of goods):";
    const other = "CRA 2015 s.23 [OGL-3.0] (Right to repair):";
    const summary = `${source} ${FIRST} ${REST}\n${other} ${FIRST} ${FIRST}`;
    answer({ summary });
    const [from, lead, rest, from2, rest2] = panel()!.querySelectorAll("p");
    expect(from!.textContent).toBe(source);
    expect(from).toHaveClass("text-sm");
    expect(lead!.textContent).toBe(FIRST);
    expect(rest!.textContent).toBe(REST);
    expect(from2!.textContent).toBe(other);
    expect(rest2!.textContent).toBe(`${FIRST} ${FIRST}`);
    expect(rest2).not.toHaveClass("font-semibold");
    // Copied or read out, it is the API's text.
    const said = [...panel()!.childNodes].slice(1).map((node) => node.textContent);
    expect(said.join("").trim().split(/\s+/)).toEqual(summary.split(/\s+/));
  });

  it("is all in the usual size when the first sentence is not certain", () => {
    const summary = `Some faults, e.g. Rust near a mounting, come back. ${FIRST} ${FIRST}`;
    answer({ summary });
    const words = panel()!.querySelectorAll("p");
    expect(words).toHaveLength(1);
    expect(words[0]!.textContent).toBe(summary);
    expect(words[0]).not.toHaveClass("font-semibold");
  });

  it.each(["PolicyBlocked", "EvidenceUnavailable"])("leaves a refusal as it is: %s", (status) => {
    expect(answer({ status })).toHaveTextContent("satisfactory quality");
    expect(panel()).toBeNull();
  });

  it("shows the car at night when there is no car check left", () => {
    const card = answer({ status: "LimitReached", summary: CHECKS });
    expect(card).toHaveTextContent(CHECKS);
    expect(drawing()).not.toBeNull();
    expect(panel()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
