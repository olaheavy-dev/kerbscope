import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing } from "./drawings";
import { wholeWindow } from "./whole-window";

// No backend runs here, so the refusals are prepared. The words are the server's, and it has its own tests
// for them (backend VisitorLimitTests). `journeys/limits.spec.ts` reaches a limit on the real server.
const BUSY = "You have asked a lot in a short time. Wait a moment and try again.";
const CHECKS =
  "You have reached today's limit for car checks. You can check more cars after midnight.";
const RATINGS =
  "You have reached today's limit for ratings. You can rate more answers after midnight.";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const refuse = (page: Page, path: string, error: string) =>
  page.route(`**/api/v1/${path}`, (route) =>
    route.fulfill({ status: 429, headers: { "retry-after": "60" }, json: { error } }),
  );

async function check(page: Page, message: Locator, picture: string, around: Locator) {
  await expect(message).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await expect(around).toHaveScreenshot(picture);
}

/** How many parts each drawing has. */
const AMBER_LIGHT = 8;
const NIGHT = 4;

/** The whole car shows at each width and text size, and the button is large enough to press. */
const fits = (page: Page, parts: number, buttons: number) =>
  atEachSize(page, async (at) => {
    await expectWholeDrawing(page.locator("[data-drawing]"), parts, at);
    await expectNoSidewaysScroll(page, at);
    const again = page.getByRole("button", { name: "Try again" });
    await expect(again).toHaveCount(buttons);
    if (buttons) expect((await again.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
  });

const box = (page: Page) => page.getByLabel(/number plate$/);

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

test("a car check over the limit says so under the box, which keeps the plate", async ({
  page,
}) => {
  await refuse(page, "vehicles/audit", CHECKS);
  await page.goto("/");

  await box(page).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();

  const alert = page.getByRole("alert").filter({ hasText: CHECKS });
  await expect(box(page)).toHaveValue("YP17 KRI");
  await check(page, alert, "car-box.png", page.getByRole("main").locator("> div").first());
  await fits(page, NIGHT, 0);
});

test("a question over the limit says so under it", async ({ page }) => {
  await refuse(page, "assistant/stream", BUSY);
  await page.goto("/");

  await box(page).fill("Can I get my money back?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const answer = page.getByRole("article", { name: "Answer" });
  await expect(page.getByText("Can I get my money back?", { exact: true })).toBeVisible();
  await check(page, answer.getByRole("alert"), "question.png", answer);
  await fits(page, AMBER_LIGHT, 1);
});

test("a question about one car check too many only says so", async ({ page }) => {
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: {
          fromAgent: "Kerbscope Orchestrator",
          toAgent: "MOT History Analyst",
          toAgentId: "mot-history-analyst",
          intent: "",
          reasonCode: "ai-chosen",
        },
        status: "LimitReached",
        summary: CHECKS,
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
  await box(page).fill("Has this car been clocked?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const answer = page.getByRole("article", { name: "Answer" });
  await expect(answer.getByText(CHECKS)).toBeVisible();
  await expect(answer.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await expect(answer.getByText("Was this helpful?")).toHaveCount(0);
  await check(page, answer.getByText(CHECKS), "refused-question.png", answer);
  await fits(page, NIGHT, 0);
});

test("a comparison over the limit says so, and keeps both plates", async ({ page }) => {
  await refuse(page, "vehicles/audit", CHECKS);
  await page.goto("/");

  await box(page).fill("compare YP17 KRI with LD21 VWI");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const form = page.getByRole("form", { name: "Compare two cars" });
  await expect(form.getByLabel("First car's number plate")).toHaveValue("YP17KRI");
  await expect(form.getByLabel("Second car's number plate")).toHaveValue("LD21VWI");
  // It is about the person, so it stands once for both cars.
  await expect(form.getByText(CHECKS)).toHaveCount(1);
  await check(page, form.getByText(CHECKS), "comparison.png", form);
});

test("a rating over the limit says so under the answer", async ({ page }) => {
  await refuse(page, "assistant/ratings", RATINGS);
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
        status: "Completed",
        summary: "A dealer must sell a car that is of satisfactory quality.",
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
  await box(page).fill("What are my rights?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const answer = page.getByRole("article", { name: "Answer" });
  await answer.getByRole("button", { name: "Yes" }).click();

  // The alert makes the page taller, so it must be there before the window takes the page's height.
  await expect(answer.getByRole("alert")).toBeVisible();
  await wholeWindow(page);
  await check(page, answer.getByRole("alert"), "rating.png", answer);
});

test("a letter over the limit says so above it, and keeps what was typed", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-07-08T12:00:00Z"));
  await refuse(page, "vehicles/audit", CHECKS);
  await page.route("**/api/v1/verifiers/cra-window", (route) =>
    route.fulfill({
      json: {
        tier: "SixMonthRepairOrReplace",
        daysSincePurchase: 120,
        daysRemainingInCurrentWindow: 62,
        creditCardLiability: "NotCreditCard",
        statutoryCitation: "",
        summary: "",
        lastDayToReject: "2026-04-09",
        lastDayOfSixMonths: "2026-09-09",
      },
    }),
  );
  await page.goto("/rights");
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const window = page.getByRole("dialog");
  await window.getByLabel("A dealer", { exact: true }).check();
  await window.getByLabel("When did you get the car?").fill("2026-03-10");
  await window.getByLabel("When did you first notice the fault?").fill("2026-07-01");
  await window.getByLabel("Hire purchase (HP)").check();
  await window.getByRole("button", { name: "Check your rights" }).click();
  await window.getByRole("button", { name: "Start the letter" }).click();
  await window.getByLabel("What is wrong with the car?").fill("The gearbox slips.");
  await window.getByLabel("The car's number plate").fill("yp17 kri");
  await window.getByLabel("The finance company's name").fill("Kerb Finance Ltd");
  await window.getByLabel("The dealer's name").fill("Kerb Cars Ltd");
  await window.getByLabel("Your agreement number").fill("KF 1234");
  await window.getByLabel("Your name").fill("Sam Driver");
  await window.getByRole("button", { name: "Write the letter" }).click();

  const message = window.getByText(`${CHECKS} The letter has only the number plate, so check it.`);
  await expect(window.getByLabel("The car's number plate")).toHaveValue(/yp17 ?kri/i);
  await expect(window.getByLabel("What is wrong with the car?")).toHaveValue("The gearbox slips.");
  await message.scrollIntoViewIfNeeded();
  await check(page, message, "letter.png", message.locator(".."));
});

for (const [name, limit] of [
  ["a short time", BUSY],
  ["the day", CHECKS],
] as const) {
  test(`a rights check over the limit of ${name} says so in the window and on the card`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2026-07-08T12:00:00Z"));
    await refuse(page, "verifiers/cra-window", limit);
    await page.goto("/rights");
    await page.getByRole("button", { name: "Answer four questions" }).click();
    const window = page.getByRole("dialog");
    await window.getByLabel("A dealer", { exact: true }).check();
    await window.getByLabel("When did you get the car?").fill("2026-03-10");
    await window.getByLabel("When did you first notice the fault?").fill("2026-07-01");
    await window.getByLabel("Hire purchase (HP)").check();
    await window.getByRole("button", { name: "Check your rights" }).click();

    const form = window.locator("form");
    await expect(form.getByRole("alert")).toHaveText(limit);
    await expect(window.getByLabel("When did you get the car?")).toHaveValue("2026-03-10");
    await expect(window.getByText(/could not check/)).toHaveCount(0);
    const picture = name === "the day" ? "day" : "busy";
    await check(page, form.getByRole("alert"), `rights-${picture}.png`, form);
    await page.keyboard.press("Escape");
    const card = page.getByRole("article", { name: "Your rights" });
    await expect(window).toBeHidden();
    // The card's own line, and the words for a person who hears the page.
    const lines = card.locator("p:not(dialog *)").filter({ hasText: limit });
    await expect(lines).toHaveCount(2);
    // Without this, the question box at the bottom of a phone is over the card in its picture.
    await wholeWindow(page);
    await check(page, lines.first(), `rights-${picture}-card.png`, card);
  });
}
