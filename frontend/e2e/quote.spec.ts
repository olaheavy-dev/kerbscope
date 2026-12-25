import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

const WRONG_TOTAL = {
  subtotalExVatGbp: 321,
  vatAmountGbp: 64.2,
  totalGbp: 385.2,
  vatDifferenceGbp: null,
  totalDifferenceGbp: 94.8,
  result: "WrongTotal",
};

async function checkQuote(page: Page) {
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({ status: 200, json: WRONG_TOTAL }),
  );
  await page.goto("/quote");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("What is it for? (optional)").fill("Front brake pads and fitting");
  await page.getByLabel("Price, in pounds").fill("£321.00");
  await page.getByLabel("Total on the quote, in pounds (optional)").fill("480");
  await page.keyboard.press("Enter");
}

test("a wrong total is explained, in view, on every screen size", async ({ page }) => {
  await checkQuote(page);
  const heading = page.getByRole("heading", { name: "The total is £94.80 more than it should be" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.getByText(/^I make the total £385.20/)).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

test("every control is big enough to tap, and mistakes are named", async ({ page }) => {
  await page.goto("/quote");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Add a discount" }).click();
  await page.getByRole("button", { name: "Check the sums" }).click();
  await expect(page.getByText("Enter the price.")).toBeVisible();
  await expect(page.getByText("Enter the discount.")).toBeVisible();
  await expect(page.getByLabel("Price, in pounds")).toBeFocused();

  const small = await page
    .locator("a, button, input[type=text], label:has(input)")
    .evaluateAll((all) =>
      all
        .filter((element) => element.getBoundingClientRect().height < 44)
        .map((element) => element.textContent),
    );
  expect(small).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

test("the home page leads to the quote page, and back", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Garage quote" }).click();
  await expect(page.getByRole("heading", { name: "Check a garage quote" })).toBeVisible();
  await page.getByRole("link", { name: "Car check" }).click();
  await expect(page.getByLabel("Number plate")).toBeVisible();
});
