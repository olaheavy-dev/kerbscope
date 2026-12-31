import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { PCP, PCP_TYPED } from "../src/lib/finance/testing/reports";
import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing, SKY } from "./drawings";

// No backend runs here, so these replies are prepared. The words are the server's, and it has its own
// tests for them. `journeys/scope.spec.ts` asks the real server with the AI off.
const OFF_TOPIC =
  "We can only help with used cars. You can ask about a car's MOT, a garage quote, a finance offer, your rights or a letter.";
const GREETING = "Enter a number plate, or ask a question about a used car.";
const CHOICES = [
  "Car history and MOT",
  "A garage quote",
  "Finance offer",
  "Your rights",
  "Write a letter",
];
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

async function expectButtonsFit(page: Page, reply: Locator) {
  await atEachSize(page, async (at) => {
    await expectNoSidewaysScroll(page, at);
    const frame = (await reply.boundingBox())!;
    const cut = await reply
      .getByRole("button")
      .evaluateAll((all) => all.filter((button) => button.scrollWidth > button.clientWidth).length);
    expect(cut, at).toBe(0);
    for (const name of CHOICES) {
      const button = (await reply.getByRole("button", { name }).boundingBox())!;
      expect(button.height, at).toBeGreaterThanOrEqual(44);
      expect(button.x + button.width, at).toBeLessThanOrEqual(frame.x + frame.width);
    }
  });
}

/** The buttons in their lines, from top to bottom. */
async function linesOf(reply: Locator) {
  const buttons = await reply.getByRole("button").evaluateAll((all) =>
    all.map((button) => {
      const { left, right, height, top } = button.getBoundingClientRect();
      return { left, right, height, top: Math.round(top) };
    }),
  );
  return [...new Set(buttons.map(({ top }) => top))].map((top) =>
    buttons.filter((button) => button.top === top),
  );
}

async function expectFullLines(page: Page, reply: Locator, lengths: Record<number, number[]>) {
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  for (const [width, expected] of Object.entries(lengths)) {
    await page.setViewportSize({ width: Number(width), height: 800 });
    const lines = await linesOf(reply);
    expect(
      lines.map((line) => line.length),
      width,
    ).toEqual(expected);
    for (const line of lines) {
      // No words need a second line.
      for (const { height } of line) expect(height, width).toBeLessThan(45);
      expect(Math.abs(line[0]!.left - lines[0]![0]!.left), width).toBeLessThan(1);
      expect(Math.abs(line.at(-1)!.right - lines[0]!.at(-1)!.right), width).toBeLessThan(1);
    }
  }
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

test("a question about something else gets our reply and five buttons that open tools", async ({
  page,
}) => {
  const reply = await ask(page, "best pizza in Leeds", "OffTopic", OFF_TOPIC);
  await expect(reply.getByRole("button")).toHaveText(CHOICES);
  for (const name of CHOICES) {
    expect(
      (await reply.getByRole("button", { name }).boundingBox())!.height,
    ).toBeGreaterThanOrEqual(44);
  }
  await check(page);
  await expect(reply).toHaveScreenshot("off-topic-reply.png");
  await expectButtonsFit(page, reply);
  await expectFullLines(page, reply, {
    390: [1, 2, 2],
    640: [2, 3],
    768: [2, 3],
    1024: [2, 3],
    1440: [2, 3],
  });

  await reply.getByRole("button", { name: "A garage quote" }).click();
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeInViewport();
  await reply.getByRole("button", { name: "Car history and MOT" }).click();
  await expect(page.getByRole("article", { name: "Answer" }).last()).toContainText(
    "Which car is it?",
  );
});

test("a greeting gets a drawing and five buttons, which ask nothing", async ({ page }) => {
  const reply = await ask(page, "thanks!", "Greeting", GREETING);
  await expect(reply).toContainText(GREETING);
  await expect(reply.getByRole("button")).toHaveText(CHOICES);
  await check(page);
  await expect(reply).toHaveScreenshot("greeting-reply.png");

  await atEachSize(page, async (at) => {
    await expectWholeDrawing(reply.locator("[data-drawing]"), 15, at);
  });
  await expectButtonsFit(page, reply);
  await expectFullLines(page, reply, { 390: [1, 2, 2], 768: [1, 2, 2] });
  // The drawing keeps its own colours, so it needs its own sky too.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
  await page.emulateMedia({ forcedColors: "active" });
  await expect(reply.locator("[data-drawing]")).toHaveCSS("background-color", SKY);
  await expect(reply).toHaveScreenshot("greeting-forced-colours.png");
  await page.emulateMedia({ forcedColors: "none" });
  let questions = 0;
  page.on("request", (request) => {
    if (request.url().includes("/assistant/")) questions++;
  });
  await reply.getByRole("button", { name: "A garage quote" }).click();
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeInViewport();
  expect(questions).toBe(0);
});

test("the finance button of a greeting opens the finance card, up to a result", async ({
  page,
}) => {
  const reply = await ask(page, "hello", "Greeting", GREETING);
  await page.route("**/api/v1/finance/check", (route) => route.fulfill({ json: PCP }));
  let questions = 0;
  page.on("request", (request) => {
    if (request.url().includes("/assistant/")) questions++;
  });
  await reply.getByRole("button", { name: "Finance offer" }).click();
  const card = page.getByRole("article", { name: "Finance check" });
  await expect(card).toBeInViewport();
  await card.getByRole("button", { name: "Type in the figures" }).click();
  const form = page.getByRole("dialog", { name: "Check a finance offer" });
  for (const [label, value] of Object.entries(PCP_TYPED))
    await form.getByLabel(label, { exact: true }).fill(value);
  await form.getByRole("button", { name: "Check these figures" }).click();
  await form.getByRole("button", { name: "Close" }).click();
  await expect(card).toContainText("£23,170 total amount payable");
  expect(questions).toBe(0);
});
