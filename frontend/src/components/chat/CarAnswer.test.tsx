import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssistantAnswer } from "@/components/chat/ChatCards";
import { type AnswerCard, spokenAnswer } from "@/lib/assistant/answerCard";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

const DISC =
  "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened";
const CARD: AnswerCard = {
  intro: null,
  car: {
    registrationNumber: "YP17 KRI",
    yearOfManufacture: 2017,
    make: "FORD",
    model: "FIESTA ZETEC",
  },
  lines: [
    {
      id: "mot.defects",
      tone: "attention",
      title: "1 advisory on 14 March 2026",
      text: null,
      items: [{ text: DISC, note: "Also on 11 March 2025." }],
    },
    {
      id: "vehicle.mileage",
      tone: "clear",
      title: "No mileage drop in 3 readings",
      text: "36,210 miles on 9 March 2024, and 54,120 miles on 14 March 2026.",
      items: [],
    },
  ],
  sources: "MOT and mileage from DVSA. Car from DVLA. Sample data, not a real car.",
};
const RAW = "DVSA (sample data): Recorded MOT items: 2026-03-14 (advisory)";

const result = (card?: AnswerCard | null): AgentRunResult => ({
  runId: "1",
  handoff: {
    fromAgent: "a",
    toAgent: "b",
    toAgentId: "mot-history-analyst",
    intent: "i",
    reasonCode: "topic-chosen",
  },
  status: "Completed",
  summary: RAW,
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
  card,
});
const show = (card?: AnswerCard | null) => {
  render(
    <AssistantAnswer
      question="What did the last MOT find?"
      plate="YP17KRI"
      result={result(card)}
      busy={false}
      onChoose={() => {}}
      onRetry={() => {}}
    />,
  );
  return screen.getByRole("article", { name: "Answer" });
};

describe("an answer about a car", () => {
  it("names the car once, and shows no raw record line", () => {
    const answer = show(CARD);
    expect(within(answer).getByText("2017 Ford Fiesta Zetec, YP17 KRI")).toBeInTheDocument();
    expect(answer).not.toHaveTextContent(/About YP17KRI|2026-03-14|FORD FIESTA/);
  });

  it("gives each fact an icon, and keeps the tester's words in full", () => {
    const answer = show(CARD);
    const facts = within(answer).getByRole("list", { name: "What the records say" });
    const lines = [...facts.children];
    expect(lines).toHaveLength(CARD.lines.length);
    for (const line of lines) expect(line.querySelector("svg")).not.toBeNull();
    expect(within(facts).getByText(DISC)).toBeInTheDocument();
    expect(facts).toHaveTextContent("Also on 11 March 2025.");
    expect(answer).toHaveTextContent(CARD.sources!);
  });

  it("uses green only for a line that was checked and is good", () => {
    const answer = show({
      ...CARD,
      lines: ["clear", "attention", "warning", "neutral", "new-tone"].map((tone) => ({
        id: `line-${tone}`,
        tone,
        title: tone,
        text: null,
        items: [],
      })),
    });
    const green = [...answer.querySelectorAll('[class*="status-success"]')].map(
      (node) => node.closest("li")?.textContent,
    );
    expect(new Set(green)).toEqual(new Set(["clear"]));
  });

  it("makes a dangerous or major grade stand out, and no other", () => {
    const answer = show({
      ...CARD,
      lines: [
        {
          id: "mot.defects",
          tone: "warning",
          title: "2 MOT items on 14 March 2026",
          text: null,
          items: [
            { text: "Major leak", note: "Dangerous." },
            { text: "Lamp", note: "Advisory. Also on 11 March 2025." },
            { text: "Sill", note: "Major on 1 May 2024, minor on 1 May 2025." },
          ],
        },
        {
          id: "x",
          tone: "warning",
          title: "1 major fault on 14 March 2026",
          text: null,
          items: [],
        },
      ],
    });
    const strong = [...answer.querySelectorAll("li .text-status-danger.font-bold")];
    expect(strong.map((word) => word.textContent)).toEqual(["Dangerous", "Major", "major"]);
    expect(answer).toHaveTextContent("Major on 1 May 2024, minor on 1 May 2025.");
  });

  it("shows a sentence with no title, and the words before the facts of a letter", () => {
    const answer = show({
      ...CARD,
      intro: "A draft letter is ready for you to review.",
      lines: [{ id: "obd.code", tone: "neutral", title: null, text: "P0420 means.", items: [] }],
    });
    expect(answer).toHaveTextContent(/A draft letter is ready for you to review\..*P0420 means\./);
  });

  it.each([undefined, null])("shows the sentences of an API that sends no card (%s)", (card) => {
    const answer = show(card);
    expect(answer).toHaveTextContent(RAW);
    expect(answer).toHaveTextContent("About YP17KRI");
  });

  it("reads the same words aloud", () => {
    expect(spokenAnswer(result(CARD))).toBe(
      `2017 Ford Fiesta Zetec, YP17 KRI. 1 advisory on 14 March 2026. ${DISC}. Also on 11 March 2025. No mileage drop in 3 readings. ${CARD.lines[1]!.text} ${CARD.sources}`,
    );
    expect(spokenAnswer(result())).toBe(RAW);
  });
});
