import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { shortQuote } from "@/components/chat/EarlierQuestion";
import type { AgentRunResult, EarlierFact } from "@/lib/vehicles/auditClient";

const NO_ANSWER = "Kerbscope could not find a checked answer to your new question.";
const code: EarlierFact = {
  number: 1,
  factId: "obd.code",
  names: "P0420",
  code: {
    title: "Fault code P0420",
    text: "Catalyst System Efficiency Below Threshold (Bank 1).",
    source: "SAE J2012",
  },
  guide: null,
  comesFirst: true,
  saysNoAnswer: true,
};
const guide: EarlierFact = {
  ...code,
  factId: "source.1",
  names: "lump",
  saysNoAnswer: false,
  code: null,
  guide: {
    factId: "source.1",
    words: [
      {
        title: "Lumps, bulges and tears",
        words: "A lump is Dangerous.",
        links: [],
        freeAdvice: null,
      },
    ],
    fullText: "The whole rule.",
    where: null,
    citation: {
      sectionRef: "MOT 5.2.3",
      title: "Tyres",
      canonicalUrl: "https://www.gov.uk/a",
      licence: "OGL-3.0",
    },
  },
};

function show(earlier: EarlierFact, earlierQuestion?: string, card?: AgentRunResult["card"]) {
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
          card,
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

  it("shows the short words of a rule under their title, with the full rule and its source", () => {
    const card = show(guide, "a lump in my tyre");
    expect(
      within(card).getByRole("heading", { level: 3, name: "Lumps, bulges and tears" }),
    ).toBeVisible();
    expect(card).toHaveTextContent("A lump is Dangerous.");
    expect(within(card).getByText("The whole rule.").closest("details")).not.toHaveAttribute(
      "open",
    );
    expect(within(card).getByRole("link", { name: "MOT 5.2.3, on GOV.UK" })).toHaveAttribute(
      "href",
      "https://www.gov.uk/a",
    );
    expect(card).toHaveTextContent("Open Government Licence v3.0");
    expect(card).not.toHaveTextContent(NO_ANSWER);
  });

  it("comes before the records of an open car", () => {
    const card = show(guide, "a lump in my tyre", {
      intro: null,
      car: {
        registrationNumber: "YP17 KRI",
        yearOfManufacture: 2017,
        make: "Ford",
        model: "Fiesta",
      },
      lines: [
        { id: "mot.defects", tone: "warning", title: "On the last MOT", text: null, items: [] },
      ],
      sources: null,
    });
    expect(card.textContent).toMatch(
      /About your earlier question.*A lump is.*YP17 KRI.*On the last MOT/,
    );
    expect(card).not.toHaveTextContent("The words of the summary.");
  });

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
    // What it is about comes late, so the words around it show.
    [`${"word ".repeat(20)}and now it says p0420`, "“…and now it says p0420”"],
    [
      `${"word ".repeat(20)}and now it says P0420 ${"again ".repeat(20)}`,
      "“…and now it says P0420 again again again again again again…”",
    ],
    [`${"a".repeat(90)}P0420`, "“…P0420”"],
  ])("cuts long words at about 60 letters: %s", (question, quoted) =>
    expect(shortQuote(question, "P0420")).toBe(quoted),
  );

  it("never cuts through a picture or a letter with an accent", () => {
    for (const letter of ["🚗", "👩🏽‍🔧", "🇬🇧", "e\u0301"])
      for (let before = 55; before < 62; before++) {
        const quoted = shortQuote(`${"a".repeat(before)}${letter.repeat(9)}`, "P0420");
        const rest = quoted.slice(1, -2).replace(/^a+/, "");
        expect(rest).toBe(letter.repeat(rest.length / letter.length));
      }
  });
});
