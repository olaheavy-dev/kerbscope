import { render, screen, within } from "@testing-library/react";

import { csharp } from "@/lib/assistant/testing/passages";
import type { SavedAnswerItem } from "@/lib/saved/calls";

import { SavedAnswers } from "./SavedAnswers";

const NOT_ADVICE = "General information, not legal advice.";
const PLACE =
  "These rules are for England, Scotland and Wales. Northern Ireland has different MOT rules.";
const TYRES = `MOT 5.2.3 (Tyre tread depth), Open Government Licence v3.0: Lumps, bulges and tears: A lump fails the MOT. Tyre tread: A tyre needs 1.6 mm. ${PLACE}`;

async function open(answer: string, more: Partial<SavedAnswerItem> = {}) {
  const item: SavedAnswerItem = {
    conversationId: "a",
    question: "Is it safe?",
    answer,
    agentName: "x",
    reasonCode: "x",
    status: "Completed",
    requiresHumanApproval: false,
    draftLetter: null,
    askedAt: "2026-12-30T14:05:00Z",
    ...more,
  };
  const load = async () => ({ kind: "done" as const, data: { answers: [item], hasMore: false } });
  render(<SavedAnswers load={load} onDeleted={() => {}} />);
  return screen.findByRole("region", { name: /^Conversation/ });
}

it("shows a passage with its source, its licence by name, its parts and where it applies", async () => {
  const shown = await open(TYRES);
  expect(within(shown).getByText("Tyre tread depth (MOT 5.2.3)")).toBeVisible();
  expect(within(shown).getByText("Open Government Licence v3.0")).toBeVisible();
  expect(
    within(shown)
      .getAllByRole("heading")
      .map((heading) => heading.textContent),
  ).toEqual(["Lumps, bulges and tears", "Tyre tread"]);
  expect(within(shown).getByText("A tyre needs 1.6 mm.")).toBeVisible();
  expect(shown).toHaveTextContent(PLACE);
  expect(
    within(shown).getByRole("link", { name: "Northern Ireland has different MOT rules." }),
  ).toHaveAttribute("href", "https://www.nidirect.gov.uk/articles/after-mot-vehicle-test");
  expect(shown).not.toHaveTextContent(NOT_ADVICE);
  expect(shown).not.toHaveTextContent(/OGL|\]\(/);
});

it.each([
  ["a time limit", "Consumer Rights Act 2015 s.22: You have 30 days.", true, {}],
  ["a passage of the law", "CRA 2015 s.22 (Time limit): You have 30 days.", true, {}],
  [
    "a refusal",
    "The Consumer Rights Act 2015 is not for this.",
    false,
    { status: "PolicyBlocked" },
  ],
  ["a car's records", "DVLA: Taxed.", false, {}],
])("says if %s is no legal advice", async (_, answer, isSaid, more) => {
  const shown = await open(answer, more);
  expect(shown.textContent!.includes(NOT_ADVICE)).toBe(isSaid);
});

it("makes no link from what a tester wrote, as in the chat", async () => {
  const note = "Brake pipe corroded [see here](https://example.com/x)";
  const shown = await open(`DVSA MOT record: ${note}`);
  expect(shown).toHaveTextContent(note);
  expect(within(shown).queryByRole("link")).toBeNull();
});

// A save keeps the words of EarlierFact.cs, in its order: the label, the fact, and that the new question has no answer.
it("never shows the fact of an earlier question as the answer to the new one", async () => {
  const sentence = (name: string) =>
    new RegExp(`string ${name} = "(.+)";`).exec(
      csharp("Kerbscope.Agents/Harness/EarlierFact.cs"),
    )![1]!;
  const lines = [sentence("Label"), "OBD P0420: Catalyst low.", sentence("NoAnswer")];
  const shown = await open([...lines, "DVLA: Taxed."].join("\n"), {
    question: "is that dangerous?",
  });

  expect(shown).toHaveTextContent(`is that dangerous?${lines.join("")}DVLATaxed.`);
  for (const line of [lines[0]!, lines[2]!]) {
    expect(within(shown).getByText(line)).toHaveClass("font-bold");
  }
});
