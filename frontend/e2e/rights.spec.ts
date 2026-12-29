import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const REPORT = {
  tier: "SixMonthRepairOrReplace",
  daysSincePurchase: 120,
  daysRemainingInCurrentWindow: 62,
  creditCardLiability: "NotCreditCard",
  statutoryCitation: "",
  summary: "",
  lastDayToReject: "2026-04-09",
  lastDayOfSixMonths: "2026-09-09",
};

/** The large window that holds the form. */
const inWindow = (page: Page) => page.getByRole("dialog");

/** The page, or the open window, is wider than the screen. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll("dialog[open] [data-scroller]")]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}`),
  );

/** The old address leads to the card in the chat. */
async function openRights(page: Page) {
  await page.goto("/rights");
  await page.getByRole("button", { name: "Answer four questions" }).click();
}

async function checkRights(page: Page) {
  await page.clock.setFixedTime(new Date("2026-07-08T12:00:00Z"));
  await page.route("**/api/v1/verifiers/cra-window", (route) => route.fulfill({ json: REPORT }));
  await openRights(page);
  await inWindow(page).getByLabel("A dealer", { exact: true }).check();
  await inWindow(page).getByLabel("When did you get the car?").fill("2026-03-10");
  await inWindow(page).getByLabel("When did you first notice the fault?").fill("2026-07-01");
  await inWindow(page).getByLabel("Hire purchase (HP)").check();
  await inWindow(page).getByRole("button", { name: "Check your rights" }).click();
}

for (const width of [360, 768, 1440]) {
  test(`the answer is in view, fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await checkRights(page);
    const heading = inWindow(page).getByRole("heading", { name: /free repair or a replacement/ });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(inWindow(page).getByText("You are here")).toBeVisible();
    await inWindow(page).getByText("Read the words of the law").click();
    await expect(inWindow(page).getByText(/must be taken not to have conformed/)).toBeVisible();

    expect(await tooWide(page)).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
  });
}

test("on a laptop the two columns line up, with no gap under the letter", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkRights(page);
  const boxOf = async (name: string | RegExp) => {
    const heading = inWindow(page).getByRole("heading", { name });
    await expect(heading).toBeVisible();
    return heading.evaluate((node) => {
      const { left, top, bottom } = node.closest("section")!.getBoundingClientRect();
      return { left, top, bottom };
    });
  };
  const answer = await boxOf(/free repair or a replacement/);
  const limits = await boxOf("The three time limits");
  const letter = await boxOf(/^Write to the/);
  const notHelp = await boxOf("When these rules may not help");
  const person = await boxOf("Talk to a person");
  expect(notHelp.left).toBeCloseTo(answer.left, 0);
  expect([letter.left, person.left].map(Math.round)).toEqual(
    [limits.left, limits.left].map(Math.round),
  );
  expect(person.top - letter.bottom).toBeLessThanOrEqual(32);
  expect(notHelp.top - answer.bottom).toBeLessThanOrEqual(32);
});

for (const width of [390, 768, 1440]) {
  test(`every control is easy to press at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await checkRights(page);
    await expect(inWindow(page).getByText("You are here")).toBeVisible();
    const small = await page
      .locator("dialog[open] :is(a, button, input[type=date], summary, label:has(input))")
      .evaluateAll((controls) =>
        controls
          .filter((control) => control.getClientRects().length > 0)
          .filter((control) => control.getBoundingClientRect().height < 44)
          .map((control) => control.textContent),
      );
    expect(small).toEqual([]);
  });
}

test("a phone shows the first question without scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openRights(page);
  await expect(inWindow(page).getByLabel("A dealer", { exact: true })).toBeInViewport();
});

for (const width of [360, 1440]) {
  test(`the letter fits and is accessible at ${width}px`, async ({ page }) => {
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({
        json: {
          vehicle: { yearOfManufacture: 2017, make: "FORD", model: "FIESTA" },
          motHistory: [{ completedDate: "2026-03-01" }],
        },
      }),
    );
    await page.setViewportSize({ width, height: 900 });
    await checkRights(page);
    await inWindow(page).getByRole("button", { name: "Start the letter" }).click();
    await inWindow(page).getByLabel("What is wrong with the car?").fill("The gearbox slips.");
    await inWindow(page).getByLabel("The car's number plate").fill("yp17 kri");
    await inWindow(page).getByLabel("The finance company's name").fill("Kerb Finance Ltd");
    await inWindow(page).getByLabel("The dealer's name").fill("Kerb Cars Ltd");
    await inWindow(page).getByLabel("Your agreement number").fill("KF 1234");
    await inWindow(page).getByLabel("Your name").fill("Sam Driver");
    await inWindow(page).getByRole("button", { name: "Write the letter" }).click();
    await expect(inWindow(page).getByLabel("Your letter")).toBeFocused();
    await expect(inWindow(page).getByLabel("Your letter")).toBeInViewport();
    await inWindow(page)
      .getByLabel(/^I have read this letter/)
      .check();
    await expect(inWindow(page).getByRole("button", { name: "Copy the letter" })).toBeEnabled();

    expect(await tooWide(page)).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
  });
}
