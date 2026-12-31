import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { shortQuote } from "@/components/chat/EarlierQuestion";
import type { AgentRunResult, EarlierFact } from "@/lib/vehicles/auditClient";

const NO_ANSWER = "Kerbscope could not find a checked answer to this question.";
const code: EarlierFact = {
  number: 1,
  factId: "obd.code",
  title: "Fault code P0420",
  text: "Catalyst System Efficiency Below Threshold (Bank 1).",
  source: "SAE J2012",
  citation: null,
  comesFirst: true,
};
const guide = (sectionRef: string, canonicalUrl: string): EarlierFact => ({
  ...code,
  factId: "source.1",
  title: "Tyre tread depth",
  source: null,
  citation: { sectionRef, title: "Tyre tread depth", canonicalUrl, licence: "OGL-3.0" },
});

function show(earlier: EarlierFact, earlierQuestion?: string) {
  render(
    <AssistantAnswer
      question="is that dangerous?"
      earlierQuestion={earlierQuestion}
      result={
        {
          runId: "run-1",
          handoff: { toAgentId: "mot-history-analyst" },
          status: "Completed",
          summary: "The words of the summary.",
          effectiveTools: [],
          toolReceipts: [],
          citations: [],
          events: [],
          draftLetter: null,
          earlier,
        } as unknown as AgentRunResult
      }
      busy={false}
      onChoose={() => {}}
      onRetry={() => {}}
    />,
  );
  return screen.getByRole("article", { name: "Answer" });
}

describe("the fact of an earlier question", () => {
  it("comes first and says that a fault code is no answer", () => {
    const card = show(code, "reader says P0420");
    const block = within(card).getByRole("region", { name: "About your earlier question" });
    expect(block).toHaveTextContent("“reader says P0420”");
    expect(block).toHaveTextContent("Fault code P0420");
    expect(card).toHaveTextContent(NO_ANSWER);
    // The page draws the fact, so the same words do not show twice.
    expect(card).not.toHaveTextContent("The words of the summary.");
  });

  it.each([
    ["MOT 5.2.3", "https://www.gov.uk/a", "MOT 5.2.3, on GOV.UK"],
    ["UK-CAZ-EURO", "https://www.gov.uk/b", "GOV.UK"],
    ["UK-ULEZ", "https://tfl.gov.uk/c", "tfl.gov.uk"],
  ])(
    "links the guide %s with its licence, and does not say that it is no answer",
    (ref, url, name) => {
      const card = show(guide(ref, url), "a lump in my tyre");
      expect(within(card).getByRole("link", { name })).toHaveAttribute("href", url);
      expect(card).toHaveTextContent("Open Government Licence v3.0");
      expect(card).not.toHaveTextContent(NO_ANSWER);
    },
  );

  it("is a closed row under an answer", () => {
    const card = show({ ...code, comesFirst: false }, "reader says P0420");
    const row = within(card).getByText("About your earlier question").closest("details")!;
    expect(row).not.toHaveAttribute("open");
    expect(row).toHaveTextContent("Fault code P0420");
    expect(card).toHaveTextContent("The words of the summary.");
    expect(card).not.toHaveTextContent(NO_ANSWER);
  });

  it("shows the person's words as text, and nothing when the page does not have them", () => {
    const card = show(code, "<b>bold</b> <img src=x>");
    expect(card).toHaveTextContent("“<b>bold</b> <img src=x>”");
    expect(card.querySelector("b, img")).toBeNull();
    document.body.innerHTML = "";
    expect(show(code).textContent).not.toMatch(/[“”]/);
  });

  it.each([
    ["short", "“short”"],
    [`${"a".repeat(60)}`, `“${"a".repeat(60)}”`],
    [`${"a".repeat(80)}`, `“${"a".repeat(60)}…”`],
    [`${"word ".repeat(12)}and more`, `“${"word ".repeat(12).trim()}…”`],
    [`${"a".repeat(58)} longer words`, `“${"a".repeat(58)}…”`],
  ])("cuts long words at about 60 letters: %s", (question, quoted) =>
    expect(shortQuote(question)).toBe(quoted),
  );
});
