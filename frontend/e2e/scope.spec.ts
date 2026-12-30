import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing, SKY } from "./drawings";

// No backend runs here, so these replies are prepared. The words are the server's, and it has its own
// tests for them. `journeys/scope.spec.ts` asks the real server with the AI off.
const OFF_TOPIC =
  "We can only help with used cars. You can ask about a car's MOT, a garage quote, your rights or a letter.";
const GREETING = "Enter a number plate, or ask a question about a used car.";
const TOPICS = ["Car history and MOT", "A garage quote", "Your rights", "Write a letter"];
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function ask(page: Page, words: string, status: string, summary: string) {
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: {
          fromAgent: "Kerbscope Orchestrator",
          toAgent: "Kerbscope Orchestrator",
          toAgentId: "",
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
      },
    }),
  );
  await page.getByLabel(/number plate$/).fill(words);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const reply = page.getByRole("article", { name: "Answer" });
  await expect(reply).toContainText(summary);
  return reply;
}

async function check(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.goto("/");
});

test("a question about something else gets our reply and four topics that open tools", async ({
  page,
}) => {
  const reply = await ask(page, "best pizza in Leeds", "OffTopic", OFF_TOPIC);
  await expect(reply.getByRole("button")).toHaveText(TOPICS);
  for (const name of TOPICS) {
    expect(
      (await reply.getByRole("button", { name }).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
  }
  await check(page);
  await expect(reply).toHaveScreenshot("off-topic-reply.png", { maxDiffPixelRatio: 0.01 });

  await reply.getByRole("button", { name: "A garage quote" }).click();
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeInViewport();
  await reply.getByRole("button", { name: "Car history and MOT" }).click();
  await expect(page.getByRole("article", { name: "Answer" }).last()).toContainText(
    "Which car is it?",
  );
});

test("a greeting gets a drawing and four buttons, which ask nothing", async ({ page }) => {
  const reply = await ask(page, "thanks!", "Greeting", GREETING);
  await expect(reply).toContainText(GREETING);
  await expect(reply.getByRole("button")).toHaveText(TOPICS);
  await check(page);
  await expect(reply).toHaveScreenshot("greeting-reply.png", { maxDiffPixelRatio: 0.01 });

  await atEachSize(page, async (at) => {
    await expectWholeDrawing(reply.locator("[data-drawing]"), 15, at);
    await expectNoSidewaysScroll(page, at);
    const frame = (await reply.boundingBox())!;
    for (const name of TOPICS) {
      const button = (await reply.getByRole("button", { name }).boundingBox())!;
      expect(button.height, at).toBeGreaterThanOrEqual(44);
      expect(button.x + button.width, at).toBeLessThanOrEqual(frame.x + frame.width);
    }
  });
  // The drawing keeps its own colours, so it needs its own sky too.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  await page.emulateMedia({ forcedColors: "active" });
  await expect(reply.locator("[data-drawing]")).toHaveCSS("background-color", SKY);
  await expect(reply).toHaveScreenshot("greeting-forced-colours.png", { maxDiffPixelRatio: 0.01 });
  await page.emulateMedia({ forcedColors: "none" });
  let questions = 0;
  page.on("request", (request) => {
    if (request.url().includes("/assistant/")) questions++;
  });
  await reply.getByRole("button", { name: "A garage quote" }).click();
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeInViewport();
  expect(questions).toBe(0);
});
