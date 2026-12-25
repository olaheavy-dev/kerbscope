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

async function checkRights(page: Page) {
  await page.clock.setFixedTime(new Date("2026-07-08T12:00:00Z"));
  await page.route("**/api/v1/verifiers/cra-window", (route) => route.fulfill({ json: REPORT }));
  await page.goto("/rights");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("A dealer", { exact: true }).check();
  await page.getByLabel("When did you get the car?").fill("2026-03-10");
  await page.getByLabel("When did you first notice the fault?").fill("2026-07-01");
  await page.getByLabel("Hire purchase (HP)").check();
  await page.getByRole("button", { name: "Check my rights" }).click();
}

for (const width of [360, 768, 1440]) {
  test(`the answer is in view, fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await checkRights(page);
    const heading = page.getByRole("heading", { name: /free repair or a replacement/ });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(page.getByText("You are here")).toBeVisible();
    await page.getByText("Read the words of the law").click();
    await expect(page.getByText(/must be taken not to have conformed/)).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
  });
}

for (const width of [390, 768, 1440]) {
  test(`every control is easy to press at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await checkRights(page);
    await expect(page.getByText("You are here")).toBeVisible();
    const small = await page
      .locator("main a, main button, main input[type=date], main summary, main label:has(input)")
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
  await page.goto("/rights");
  await expect(page.getByLabel("A dealer", { exact: true })).toBeInViewport();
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
    await page.getByLabel("What is wrong with the car?").fill("The gearbox slips.");
    await page.getByLabel("The car's number plate").fill("yp17 kri");
    await page.getByLabel("The finance company's name").fill("Kerb Finance Ltd");
    await page.getByLabel("The dealer's name").fill("Kerb Cars Ltd");
    await page.getByLabel("Your agreement number").fill("KF 1234");
    await page.getByLabel("Your name").fill("Sam Driver");
    await page.getByRole("button", { name: "Write the letter" }).click();
    await expect(page.getByLabel("Your letter")).toBeFocused();
    await expect(page.getByLabel("Your letter")).toBeInViewport();
    await page.getByLabel(/^I have read this letter/).check();
    await expect(page.getByRole("button", { name: "Copy the letter" })).toBeEnabled();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
  });
}
