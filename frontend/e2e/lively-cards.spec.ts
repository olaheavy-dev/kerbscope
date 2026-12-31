import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing } from "./drawings";
import { wholeWindow } from "./whole-window";

// The cards that start a check, and an answer in words (#514). The limits are in limits.spec.ts. No backend runs here,
// so the answer is prepared.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LONG =
  "You can ask the dealer for a free repair within six months of the day that you got the car. " +
  "The dealer pays for the repair, also for the parts and the work.\n" +
  "Write down what is wrong, e.g. The noise and the day that you first heard it, and keep the messages.";

/** A passage of our own sources, in the form of the API (AnswerFacts.cs). */
function passage(file: string, ref: string) {
  const text = readFileSync(join(__dirname, "../../backend/data/rag-seed", file), "utf8");
  const licence = /^licence: (.+)$/m.exec(text)![1];
  const section = text.split(/^## /m).find((part) => part.startsWith(`[${ref}]`))!;
  const [heading = "", ...content] = section.split("\n");
  return `${ref} [${licence}] (${heading.slice(ref.length + 3)}): ${content.join("\n").trim()}`;
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

async function look(page: Page, card: Locator, picture: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  await wholeWindow(page);
  await expect(card).toHaveScreenshot(`${picture}.png`);
}

for (const { name, chip, button, parts } of [
  { name: "quote", chip: "Garage quote", button: "Type in the quote", parts: 13 },
  { name: "rights", chip: "Your rights", button: "Answer four questions", parts: 29 },
])
  test(`the ${name} card shows the tour's drawing until there is a result`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: chip, exact: true }).first().click();
    const start = page.getByRole("button", { name: button });
    await expect(start).toBeVisible();
    const card = page.getByRole("article").filter({ has: page.locator("[data-drawing]") });
    await look(page, card, name);

    await atEachSize(page, async (at) => {
      await expectWholeDrawing(card.locator("[data-drawing]"), parts, at);
      await expectNoSidewaysScroll(page, at);
      expect((await start.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
    });
    await page.emulateMedia({ forcedColors: "active" });
    await expect(start).toBeVisible();
  });

async function ask(
  page: Page,
  summary: string,
  status = "Completed",
  toAgentId = "consumer-rights-specialist",
) {
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: {
          fromAgent: "Kerbscope Orchestrator",
          toAgent: "UK Consumer Rights",
          toAgentId,
          intent: "",
          reasonCode: "ai-chosen",
        },
        status,
        summary,
        effectiveTools: [],
        toolReceipts: [],
        citations: [],
        requiresHumanApproval: false,
        approvalNote: null,
        events: [],
        factIds: [],
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("What are my rights?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const answer = page.getByRole("article", { name: "Answer" });
  await expect(answer).toContainText(summary.split("\n")[0]!);
  return answer;
}

const sizes = (answer: Locator) =>
  answer
    .locator("> .bg-accent-soft > p")
    .evaluateAll((words) => words.map((word) => parseFloat(getComputedStyle(word).fontSize)));

test("a short answer in words is large on the blue panel", async ({ page }) => {
  const answer = await ask(page, "A dealer must sell a car that is of satisfactory quality.");
  expect(await sizes(answer)).toEqual([expect.any(Number)]);
  expect((await sizes(answer))[0]).toBeGreaterThan(16);
  await look(page, answer, "short-answer");
});

test("a long answer has only its first sentence large", async ({ page }) => {
  const answer = await ask(page, LONG);
  const [lead, rest] = await sizes(answer);
  expect(rest).toBe(16);
  expect(lead).toBeGreaterThan(16);
  await look(page, answer, "long-answer");

  await atEachSize(page, async (at) => {
    await expectNoSidewaysScroll(page, at);
    const frame = (await answer.boundingBox())!;
    const panel = (await answer.locator("> .bg-accent-soft").boundingBox())!;
    expect(panel.x + panel.width, at).toBeLessThanOrEqual(frame.x + frame.width);
  });
  // Without its colour, the panel still has an edge.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(answer.locator("> .bg-accent-soft")).toHaveCSS("border-top-width", "1px");
});

for (const { name, file, ref, agent, isTooLong } of [
  { name: "source-law", file: "statutes/consumer-rights-act-2015.md", ref: "CRA 2015 s.22" },
  {
    name: "source-six-months",
    file: "statutes/consumer-rights-act-2015.md",
    ref: "CRA 2015 s.19",
  },
  {
    name: "source-mot",
    file: "mot-manual/dvsa-mot-defects.md",
    ref: "MOT 1.1.14",
    agent: "mot-history-analyst",
  },
  // Its first sentence is too long to be large.
  {
    name: "source-longest",
    file: "statutes/consumer-credit-act-1974.md",
    ref: "CCA 1974 s.100",
    isTooLong: true,
  },
])
  test(`an answer from our sources has its source in a small line: ${ref}`, async ({ page }) => {
    const answer = await ask(page, passage(file, ref), "Completed", agent);
    const [source, ...text] = await sizes(answer);
    expect(source).toBe(14);
    if (isTooLong) expect(text).toEqual([16]);
    else {
      expect(text).toEqual([expect.any(Number), 16]);
      expect(text[0]).toBeGreaterThan(16);
    }
    // High enough that the bars of the page cover nothing of the picture.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 1400 });
    await look(page, answer.locator("> .bg-accent-soft"), name);
    await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
  });

test("a refusal is not on the blue panel", async ({ page }) => {
  const answer = await ask(page, "We could not check that answer.", "EvidenceUnavailable");
  await expect(answer.locator("> .bg-accent-soft")).toHaveCount(0);
});
