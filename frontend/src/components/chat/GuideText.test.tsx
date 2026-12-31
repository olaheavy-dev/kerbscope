import { cleanup, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { CONSUMER_SERVICE, NATIONS } from "@/lib/help/contacts";
import type { AgentRunResult, GuidePassage } from "@/lib/vehicles/auditClient";

// Long enough that only the first sentence is large.
const REST =
  "That is in the main grooves, across the middle three quarters of the tread and all the way round. Less is Dangerous.";
const TYRE: GuidePassage = {
  factId: "source.1",
  words: [
    {
      title: null,
      words: `A car's tyres need at least 1.6 mm of tread. ${REST}`,
      links: [],
      freeAdvice: null,
    },
  ],
  fullText:
    "Section 5.2.3 requires at least 1.6 mm (see the [GOV.UK note](https://www.gov.uk/note)). It is a Dangerous defect.",
  where: "For England. [Northern Ireland differs.](https://www.nidirect.gov.uk/mot)",
  citation: {
    sectionRef: "MOT 5.2.3",
    title: "Tyre tread depth",
    canonicalUrl: "https://www.gov.uk/tyres",
    licence: "OGL-3.0",
  },
};
const LAW: GuidePassage = {
  factId: "source.1",
  words: [
    {
      title: null,
      words: "Section 22 gives a short-term right to reject. It ends after 30 days.",
      links: [],
      freeAdvice: null,
    },
  ],
  fullText: null,
  where: null,
  citation: {
    sectionRef: "CRA 2015 s.22",
    title: "Time limit",
    canonicalUrl: "https://www.legislation.gov.uk/ukpga/2015/15/section/22",
    licence: "OGL-3.0",
  },
};
const OTHER = { ...TYRE.citation, sectionRef: "MOT 1.1.14", title: "Brake discs" };
const NOT_ADVICE = "General information, not legal advice.";
const lineOf = ({ citation: { sectionRef, title }, words }: GuidePassage) =>
  `${sectionRef} (${title}), Open Government Licence v3.0: ${words.map((part) => part.words).join(" ")}`;

function answer(guides: GuidePassage[], change: Partial<AgentRunResult> = {}) {
  const result = {
    runId: "run-1",
    handoff: { toAgentId: "mot-history-analyst" },
    status: "Completed",
    summary: guides.map(lineOf).join("\n"),
    toolReceipts: [],
    citations: [...guides.map(({ citation }) => citation), OTHER],
    events: [],
    draftLetter: null,
    factIds: guides.map(({ factId }) => factId),
    guides,
    ...change,
  } as unknown as AgentRunResult;
  render(
    <AssistantAnswer
      question="How much tread is legal?"
      result={result}
      busy={false}
      onChoose={() => {}}
      onRetry={() => {}}
    />,
  );
  return screen.getByRole("article", { name: "Answer" });
}
const rowIn = (card: HTMLElement) =>
  within(card).queryByText("Read the full rule")?.closest("details");

describe("a passage of our sources", () => {
  it("shows its short words, then the full rule in a closed row, then its source", () => {
    const card = answer([TYRE]);
    const lead = within(card).getByText("A car's tyres need at least 1.6 mm of tread.");
    expect(lead).toHaveClass("font-semibold");
    expect(within(card).getByText(REST)).toBeInTheDocument();
    const row = rowIn(card)!;
    expect(row).not.toHaveAttribute("open");
    expect(row).toHaveTextContent("Section 5.2.3 requires at least 1.6 mm");
    const link = within(card).getByRole("link", { name: "Tyre tread depth (MOT 5.2.3)" });
    expect(link).toHaveAttribute("href", "https://www.gov.uk/tyres");
    expect(within(card).getByText("Open Government Licence v3.0")).toBeInTheDocument();
    expect(lead.compareDocumentPosition(row)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(row.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(card).not.toHaveTextContent("OGL-3.0");
    expect(card).not.toHaveTextContent(NOT_ADVICE);
  });

  it("names no source that the answer does not use", () => {
    const card = answer([TYRE]);
    expect(card).not.toHaveTextContent("Brake discs");
    expect(card).not.toHaveTextContent("Where this comes from");
  });

  it("gives each part its own heading when the question can be about several", () => {
    const words = [
      { title: "Lumps", words: "A lump is Dangerous.", links: [], freeAdvice: null },
      { title: "Tread", words: "It needs 1.6 mm.", links: [], freeAdvice: null },
    ];
    const card = answer([{ ...TYRE, words }]);
    expect(
      within(card)
        .getAllByRole("heading", { level: 3 })
        .slice(0, 2)
        .map((heading) => heading.textContent),
    ).toEqual(["Lumps", "Tread"]);
    expect(within(card).getByText("A lump is Dangerous.")).not.toHaveClass("font-semibold");
    expect(within(card).getAllByText("Read the full rule")).toHaveLength(1);
  });

  it("offers the next pages, and the free advice service of every nation", () => {
    const card = answer([
      {
        ...TYRE,
        words: [
          {
            ...TYRE.words[0]!,
            links: [{ name: "A checker", url: "https://www.gov.uk/checker" }],
            freeAdvice: "Get free advice.",
          },
        ],
      },
    ]);
    const links = within(card).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      expect.arrayContaining([
        "https://www.gov.uk/checker",
        ...NATIONS.map((nation) => CONSUMER_SERVICE[nation].link),
      ]),
    );
    expect(card).toHaveTextContent("Get free advice.");
  });

  it("does not show the number and the licence of our own notes", () => {
    const citation = { ...TYRE.citation, sectionRef: "PLAYBOOK-01", licence: "kerbscope-curated" };
    const card = answer([{ ...TYRE, citation }], { citations: [citation] });
    expect(within(card).getByRole("link", { name: citation.title })).toBeVisible();
    expect(card).not.toHaveTextContent(/PLAYBOOK|curated/);
  });

  it("says where in the UK it applies, with a link", () => {
    const card = answer([TYRE]);
    expect(card).toHaveTextContent("For England. Northern Ireland differs.");
    const link = within(card).getByRole("link", { name: "Northern Ireland differs." });
    expect(link).toHaveAttribute("href", "https://www.nidirect.gov.uk/mot");
  });

  it("has a real link in its full text", () => {
    const row = rowIn(answer([TYRE]))!;
    expect(row).toHaveTextContent("(see the GOV.UK note). It is");
    const link = [...row.querySelectorAll("a")].map((a) => [a.textContent, a.href]);
    expect(link).toEqual([["GOV.UK note", "https://www.gov.uk/note"]]);
  });

  it("shows all its words and no row when it has no short words, and law says that it is no advice", () => {
    const card = answer([LAW]);
    expect(rowIn(card)).toBeUndefined();
    expect(card).toHaveTextContent("It ends after 30 days.");
    expect(within(card).getByText(NOT_ADVICE)).toBeInTheDocument();
  });

  it("says that a private sale is general information too, and a refusal does not", () => {
    const change = { summary: "The Act does not cover it.", citations: [LAW.citation] };
    expect(answer([], change)).toHaveTextContent(NOT_ADVICE);
    cleanup();
    expect(answer([], { ...change, status: "PolicyBlocked" })).not.toHaveTextContent(NOT_ADVICE);
  });

  it("has a large sentence only when it comes first", () => {
    const card = answer([TYRE], { summary: `P0420 is a code.\n${lineOf(TYRE)}` });
    expect(within(card).getByText("P0420 is a code.")).toHaveClass("font-semibold");
    expect(within(card).getByText(TYRE.words[0]!.words)).not.toHaveClass("font-semibold");
  });

  it("is in the answer about a car too, beside the other sources", () => {
    const card = answer([TYRE], {
      factIds: ["mot.latest", "source.1"],
      card: {
        intro: null,
        car: null,
        lines: [
          { id: "mot.latest", tone: "clear", title: "It passed", text: null, items: [] },
          { id: "source.1", tone: "neutral", title: null, text: lineOf(TYRE), items: [] },
        ],
        sources: null,
      },
    });
    const records = within(card).getByRole("list", { name: "What the records say" });
    expect(records).toHaveTextContent(TYRE.words[0]!.words);
    expect(records).not.toHaveTextContent("v3.0:");
    expect(rowIn(records)).not.toHaveAttribute("open");
    expect(card).toHaveTextContent("Brake discs (MOT 1.1.14)");
    expect(
      within(card).getAllByRole("link", { name: "Tyre tread depth (MOT 5.2.3)" }),
    ).toHaveLength(1);
  });
});
