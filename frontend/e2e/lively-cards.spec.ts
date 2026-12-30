import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing } from "./drawings";

// The cards that start a check, and an answer in words (#514). The limits are in limits.spec.ts. No backend runs here,
// so the answer is prepared.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LONG =
  "You can ask the dealer for a free repair within six months of the day that you got the car. " +
  "The dealer pays for the repair, also for the parts and the work.\n" +
  "Write down what is wrong, e.g. The noise and the day that you first heard it, and keep the messages.";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

async function look(page: Page, card: Locator, picture: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  await expect(card).toHaveScreenshot(`${picture}.png`, { maxDiffPixelRatio: 0.01 });
}

for (const { name, chip, button } of [
  { name: "quote", chip: "Garage quote", button: "Type in the quote" },
  { name: "rights", chip: "Your rights", button: "Answer four questions" },
])
  test(`the ${name} card shows the tour's drawing until there is a result`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: chip, exact: true }).first().click();
    const start = page.getByRole("button", { name: button });
    await expect(start).toBeVisible();
    const card = page.getByRole("article").filter({ has: page.locator("[data-drawing]") });
    await look(page, card, name);

    await atEachSize(page, async (at) => {
      await expectWholeDrawing(card.locator("[data-drawing]"), at);
      await expectNoSidewaysScroll(page, at);
      expect((await start.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
    });
    await page.emulateMedia({ forcedColors: "active" });
    await expect(start).toBeVisible();
  });

async function ask(page: Page, summary: string, status = "Completed") {
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: {
          fromAgent: "Kerbscope Orchestrator",
          toAgent: "UK Consumer Rights",
          toAgentId: "consumer-rights-specialist",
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

test("a refusal is not on the blue panel", async ({ page }) => {
  const answer = await ask(page, "We could not check that answer.", "EvidenceUnavailable");
  await expect(answer.locator("> .bg-accent-soft")).toHaveCount(0);
});
