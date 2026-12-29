import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { HINTS, TOUR_STEPS } from "../src/lib/help/tour";

// "Show me around" and the hints (#407). No backend runs here, so answer for it, as the live site does.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const tourButton = (page: Page) => page.getByRole("button", { name: "Show me around" });
const tour = (page: Page) => page.getByRole("article", { name: "Show me around" });
const inTour = (page: Page, name: string) => tour(page).getByRole("button", { name });
const box = (page: Page) => page.getByRole("textbox", { name: /number plate$/ });
const lastTurn = (page: Page) => page.getByTestId("chat-turn").last();

async function openTour(page: Page) {
  await page.goto("/");
  await tourButton(page).click();
  await expect(tour(page)).toBeVisible();
}

const setText = (page: Page, size: string) =>
  page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);

const sideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("the keyboard alone opens the tour, reads each step and tries one", async ({ page }) => {
  await page.goto("/");
  await tourButton(page).focus();
  await page.keyboard.press("Enter");
  await expect(lastTurn(page)).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(inTour(page, "Close the tour")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(inTour(page, "Enter a number plate")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(inTour(page, "Next")).toBeFocused();
  for (const { title } of TOUR_STEPS.slice(1)) {
    await page.keyboard.press("Enter");
    await expect(tour(page).getByRole("heading")).toHaveText(title);
  }
  // Next is gone at the end, and one more press of Enter does nothing.
  await expect(inTour(page, "Next")).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(tour(page).getByRole("heading")).toHaveText("Compare two cars");
  await page.keyboard.press("Tab");
  await expect(inTour(page, "Open the comparison")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(tour(page).getByRole("heading")).toHaveText("Know your rights");
  await inTour(page, "Open the rights check").focus();
  await page.keyboard.press("Enter");
  await expect(lastTurn(page)).toBeFocused();
  await expect(lastTurn(page)).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Answer four questions" })).toBeFocused();
});

test("typed words open the tour with no request, and nothing is stored", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const stored = () =>
    page.evaluate(() => [{ ...localStorage }, { ...sessionStorage }, document.cookie]);
  const before = [await stored(), await context.cookies()];
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) requests.push(request.url());
  });
  await box(page).fill("what can you do?");
  await box(page).press("Enter");
  await expect(tour(page)).toBeInViewport();
  await expect(box(page)).not.toBeFocused();
  for (let step = 1; step < TOUR_STEPS.length; step++) await inTour(page, "Next").click();
  await inTour(page, "Back").click();
  await inTour(page, "Open the rights check").click();
  await page.getByRole("button", { name: "Hide this hint" }).click();
  await inTour(page, "Close the tour").click();
  expect(requests).toEqual([]);
  expect([await stored(), await context.cookies()]).toEqual(before);

  // The page is loaded again, so the hint is there again.
  await page.reload();
  await page.getByRole("main").getByRole("button", { name: "Your rights" }).click();
  await expect(page.getByText(HINTS.rights)).toBeVisible();
});

test("Close goes back to the start, or to the card beside the tour", async ({ page }) => {
  await openTour(page);
  await inTour(page, "Close the tour").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you need help with?");
  await expect(tourButton(page)).toBeFocused();
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await tourButton(page).click();
  await page.getByRole("button", { name: "Garage quote", exact: true }).click();
  await inTour(page, "Close the tour").click();
  await expect(tour(page)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What did the garage quote?" })).toBeInViewport();
  await expect(lastTurn(page)).toBeFocused();
});

test("without a car, the first step puts the person in the box for a number plate", async ({
  page,
}) => {
  await openTour(page);
  await inTour(page, "Enter a number plate").click();
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/made.up/i)).toHaveCount(0);
});

for (const width of [360, 390, 768, 1280]) {
  for (const size of ["100%", "200%"]) {
    test(`every step fits at ${width} px with text at ${size}, and Next stays in its place`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 844 });
      await openTour(page);
      await setText(page, size);
      const place = () =>
        inTour(page, "Next").evaluate((button) => {
          const card = button.closest("article")!.getBoundingClientRect();
          const { left, top } = button.getBoundingClientRect();
          return [Math.round(left - card.left), Math.round(top - card.top)];
        });
      const first = await place();
      for (const [index, { title }] of TOUR_STEPS.entries()) {
        await expect(tour(page).getByRole("heading")).toHaveText(title);
        expect(await sideways(page), title).toBeLessThanOrEqual(0);
        const buttons = await tour(page)
          .getByRole("button")
          .evaluateAll((all) =>
            all.map((button) => {
              const { width: wide, height } = button.getBoundingClientRect();
              return {
                isLarge: wide >= 44 && height >= 44,
                isCut: button.scrollWidth > button.clientWidth + 1,
              };
            }),
          );
        expect(buttons).toHaveLength(index === 0 || index === TOUR_STEPS.length - 1 ? 3 : 4);
        for (const button of buttons) expect(button).toEqual({ isLarge: true, isCut: false });
        if (index === TOUR_STEPS.length - 1) break;
        if (size === "100%") expect(await place(), title).toEqual(first);
        await inTour(page, "Next").click();
      }
    });
  }
}

test("a phone shows the whole first step, and the start of the chat keeps its box in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(box(page)).toBeInViewport({ ratio: 1 });
  await expect(tourButton(page)).toBeInViewport({ ratio: 1 });
  await tourButton(page).click();
  await expect(inTour(page, "Next")).toBeInViewport({ ratio: 1 });
});

test("on a laptop, every button of a step stands in one row", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openTour(page);
  for (const [index, { open }] of TOUR_STEPS.entries()) {
    if (index > 0) await inTour(page, "Next").click();
    const main = await inTour(page, open).boundingBox();
    const other = await inTour(page, index === 0 ? "Next" : "Back").boundingBox();
    expect(other?.y, open).toBe(main?.y);
  }
});

test("the car rolls a few pixels, and stands still when movement is off", async ({ page }) => {
  await openTour(page);
  const names = () =>
    tour(page)
      .locator("svg g")
      .evaluateAll((groups) =>
        groups
          .map((group) => getComputedStyle(group).animationName)
          .filter((name) => name !== "none"),
      );
  expect(await names()).toEqual(["tour-piece", "tour-car"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await names()).toEqual([]);
});

test("a person who chooses their own colours sees the step, the icon and every button", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Playwright cannot set forced colours in WebKit.");
  await page.emulateMedia({ forcedColors: "active" });
  await openTour(page);
  await inTour(page, "Next").click();
  await expect(tour(page).locator("[data-icon-tile]").nth(1)).toHaveCSS("border-top-width", "1px");
  await expect(inTour(page, "Enter a number plate")).toHaveCSS("border-top-width", "1px");
});

for (const size of ["100%", "200%"]) {
  test(`axe finds nothing in the tour or a hint with text at ${size}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openTour(page);
    await setText(page, size);
    await inTour(page, "Next").click();
    await inTour(page, "Next").click();
    await inTour(page, "Open the quote check").click();
    await expect(page.getByText(HINTS.quote)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });
}

test("each step looks as chosen", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openTour(page);
  for (const [index, { id, title }] of TOUR_STEPS.entries()) {
    if (index > 0) await inTour(page, "Next").click();
    await expect(tour(page).getByRole("heading")).toHaveText(title);
    await expect(tour(page)).toHaveScreenshot(`tour-${id}.png`, {
      maxDiffPixelRatio: 0.01,
    });
  }
});
