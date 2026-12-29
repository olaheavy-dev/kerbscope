import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

// The button that explains a word (#374), in Chromium here and in WebKit through playwright.safari.config.ts.
// WCAG 2.2, 1.4.13: https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html

const dialog = (page: Page) => page.getByRole("dialog");
const button = (page: Page) => dialog(page).getByRole("button", { name: "About dealers" });
const words = (page: Page) => dialog(page).getByText(/^A dealer is anyone who sells cars/);

async function openRights(page: Page) {
  await page.goto("/rights");
  await page.getByRole("button", { name: "Answer four questions" }).click();
  await expect(button(page)).toBeVisible();
}

const setText = (page: Page, size: string) =>
  page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);

type Box = { x: number; y: number; width: number; height: number };
const covers = (one: Box, two: Box) =>
  one.x < two.x + two.width &&
  two.x < one.x + one.width &&
  one.y < two.y + two.height &&
  two.y < one.y + one.height;

/** On the screen, all of it, and beside the words that it explains. */
async function expectGoodPlace(page: Page, text: Locator, explained: Locator) {
  const popover = text.locator("xpath=ancestor-or-self::*[@popover]");
  const box = (await popover.boundingBox())!;
  const screen = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.width);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
  expect(covers(box, (await explained.boundingBox())!)).toBe(false);
}

test("a press opens it and keeps it open, and a second one closes it", async ({ page }) => {
  await openRights(page);
  const box = (await button(page).boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await button(page).click();
  await expect(words(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(700);
  await expect(words(page)).toBeVisible();
  await expect(button(page)).toHaveAttribute("aria-expanded", "true");
  // It explains the answer, and does not choose it.
  await expect(dialog(page).getByRole("radio", { name: "A dealer" })).not.toBeChecked();
  await button(page).click();
  await expect(words(page)).toBeHidden();
  await expect(button(page)).toHaveAttribute("aria-expanded", "false");
});

for (const key of ["Enter", "Space"]) {
  test(`${key} opens it and closes it, and Tab goes on`, async ({ page }) => {
    await openRights(page);
    await button(page).focus();
    await page.keyboard.press(key);
    await expect(words(page)).toBeVisible();
    await page.keyboard.press(key);
    await expect(words(page)).toBeHidden();
    await page.keyboard.press(key);
    await expect(words(page)).toBeVisible();
    await dialog(page).getByLabel("When did you get the car?").focus();
    await expect(words(page)).toBeHidden();
  });
}

test("a mouse opens it, can move onto the text, and closes it by leaving", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "A phone has no mouse.");
  await openRights(page);
  await button(page).hover();
  await expect(words(page)).toBeVisible();
  const from = (await button(page).boundingBox())!;
  const to = (await words(page).boundingBox())!;
  // Slowly, so a gap between the two would close it.
  await page.mouse.move(from.x + 22, from.y + 22);
  for (let step = 1; step <= 10; step++) {
    await page.mouse.move(from.x + 22, from.y + 22 + ((to.y + 20 - from.y - 22) * step) / 10);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(700);
  await expect(words(page)).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(words(page)).toBeHidden();
});

test("a press outside closes the text, and not the window", async ({ page }) => {
  await openRights(page);
  await button(page).click();
  await expect(words(page)).toBeVisible();
  await dialog(page).getByText("How did you pay?").click();
  await expect(words(page)).toBeHidden();
  await expect(dialog(page)).toBeVisible();
});

test("Escape closes only the text, also a second time, and then the window", async ({
  page,
  isMobile,
}) => {
  await openRights(page);
  // The mouse is no press, so a browser could put the text and the window together, and close both.
  for (let time = 0; time < 3; time++) {
    if (isMobile) await button(page).click();
    else await button(page).hover();
    await expect(words(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(words(page)).toBeHidden();
    await expect(dialog(page)).toBeVisible();
    if (!isMobile) await page.mouse.move(5, 5);
  }
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  // The window opens again with the text closed.
  await page.getByRole("button", { name: "Answer four questions" }).click();
  await expect(button(page)).toBeVisible();
  await expect(words(page)).toBeHidden();
});

test("the text does not come back when its window closes while it is open", async ({ page }) => {
  await openRights(page);
  await button(page).click();
  await expect(words(page)).toBeVisible();
  await page.goBack();
  await expect(dialog(page)).toBeHidden();
  await page.getByRole("button", { name: "Answer four questions" }).click();
  await expect(button(page)).toBeVisible();
  await expect(words(page)).toBeHidden();
});

for (const { width, height, size } of [
  { width: 360, height: 740, size: "" },
  { width: 360, height: 740, size: "200%" },
  { width: 320, height: 480, size: "200%" },
  { width: 1440, height: 900, size: "" },
]) {
  test(`it stays on a screen of ${width} by ${height} with text of ${size || "usual size"}, wherever the button is`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openRights(page);
    await setText(page, size);
    for (const block of ["start", "center", "end"] as const) {
      await button(page).evaluate((element, at) => element.scrollIntoView({ block: at }), block);
      await button(page).click();
      await expect(words(page)).toBeVisible();
      for (const explained of ["A dealer", "Anyone who sells cars as a business."]) {
        await expectGoodPlace(
          page,
          words(page),
          dialog(page).getByText(explained, { exact: true }),
        );
      }
      await button(page).click();
      await expect(words(page)).toBeHidden();
    }
    expect(
      await dialog(page)
        .locator("[data-scroller]")
        .evaluate((box) => box.scrollWidth - box.clientWidth),
    ).toBeLessThanOrEqual(0);
  });
}

test("it goes when its button is scrolled away", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await openRights(page);
  await button(page).click();
  await expect(words(page)).toBeVisible();
  await dialog(page)
    .locator("[data-scroller]")
    .evaluate((box) => box.scrollTo(0, 20));
  await expect(words(page)).toBeVisible();
  await expectGoodPlace(page, words(page), dialog(page).getByText("A dealer", { exact: true }));
  await dialog(page)
    .locator("[data-scroller]")
    .evaluate((box) => box.scrollTo(0, box.scrollHeight));
  await expect(words(page)).toBeHidden();
});

for (const theme of ["light", "dark"] as const) {
  test(`it has no access problems, closed and open (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openRights(page);
    const problems = async () =>
      (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [
        id,
        nodes.length,
      ]);
    expect(await problems()).toEqual([]);
    await button(page).click();
    await expect(words(page)).toBeVisible();
    expect(await problems()).toEqual([]);
  });
}

test("it does not move with reduced motion, and has an edge in forced colours", async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openRights(page);
  await button(page).click();
  const popover = words(page).locator("xpath=ancestor-or-self::*[@popover]");
  await expect(popover).toHaveCSS("transition-duration", "0s");
  // Playwright gives forced colours in Chromium only.
  if (browserName !== "chromium") return;
  await page.emulateMedia({ forcedColors: "active" });
  const look = await popover.evaluate((element) => {
    const { borderTopWidth, borderTopColor, backgroundColor } = getComputedStyle(element);
    return { borderTopWidth, isSame: borderTopColor === backgroundColor };
  });
  expect(look).toEqual({ borderTopWidth: "1px", isSame: false });
  await expect(button(page).locator("svg")).toBeVisible();
});

test("without the popover, as in Safari 16, the text opens in the page under its line", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const name of ["showPopover", "hidePopover", "togglePopover", "popover"]) {
      Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  });
  await page.clock.setFixedTime(new Date("2026-07-08T12:00:00Z"));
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
  await page.setViewportSize({ width: 360, height: 740 });
  await openRights(page);
  await expect(words(page)).toBeHidden();

  await button(page).click();
  await expect(words(page)).toBeVisible();
  const text = (await words(page).boundingBox())!;
  const line = (await button(page).boundingBox())!;
  expect(text.y).toBeGreaterThanOrEqual(line.y + line.height);
  expect(text.x + text.width).toBeLessThanOrEqual(360);
  for (const other of ["Anyone who sells cars as a business.", "A private seller"]) {
    const box = (await dialog(page).getByText(other, { exact: true }).boundingBox())!;
    expect(covers(text, box), other).toBe(false);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(words(page)).toBeHidden();
  await expect(dialog(page)).toBeVisible();

  await button(page).click();
  await dialog(page).getByRole("radio", { name: "A dealer" }).check();
  await dialog(page).getByLabel("When did you get the car?").fill("2026-03-10");
  await dialog(page).getByLabel("When did you first notice the fault?").fill("2026-07-01");
  await dialog(page).getByLabel("Hire purchase (HP)").check();
  await dialog(page).getByRole("button", { name: "Check your rights" }).click();
  await expect(dialog(page).getByText("You are here")).toBeVisible();
});
