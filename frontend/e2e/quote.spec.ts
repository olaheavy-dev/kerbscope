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

  expect(await smallControls(page)).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

test("the home page leads to the quote page, and back", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Garage quote" })
    .click();
  await expect(page.getByRole("heading", { name: "Check a garage quote" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Check a car" })
    .click();
  await expect(page.getByLabel("Number plate", { exact: true })).toBeVisible();
});

/** Four lines, compared with a made-up last MOT. */
async function compareLines(page: Page) {
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({
      status: 200,
      json: {
        vehicle: {
          registrationNumber: "YP17 KRI",
          make: "FORD",
          model: "FIESTA",
          yearOfManufacture: 2017,
          bodyArchetype: "Hatchback",
        },
        motHistory: [
          {
            testNumber: "1",
            completedDate: "2026-03-14",
            result: "PASSED",
            odometerMiles: 54120,
            defects: [
              {
                text: "Nearside front brake disc worn, pitted or scored, but not seriously weakened",
                severity: "ADVISORY",
                zone: "front_left_brake",
              },
              { text: "Offside rear tyre worn", severity: "MAJOR", zone: "rear_right_tyre" },
            ],
          },
        ],
        motHistoryRead: true,
        verification: {},
        provenance: { vehicleSource: "mock", motSource: "mock" },
      },
    }),
  );
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({ status: 200, json: WRONG_TOTAL }),
  );
  await page.goto("/quote");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Number plate (optional)").fill("yp17 kri");
  for (const [index, text] of ["Front brake discs", "Rear tyre", "Battery", "Labour"].entries()) {
    if (index > 0) await page.getByRole("button", { name: "Add a line" }).click();
    await page.getByLabel("What is it for? (optional)").nth(index).fill(text);
    await page.getByLabel("Price, in pounds").nth(index).fill("80.25");
  }
  await page.getByRole("button", { name: "Check the sums and the MOT" }).click();
  await expect(page.getByTestId("line-match")).toHaveCount(4);
}

const smallControls = (page: Page) =>
  page.locator("a, button, input[type=text], label:has(input)").evaluateAll((all) =>
    all
      // A link that this screen size hides has no size, and one in a sentence can be small.
      .filter((element) => element.getClientRects().length > 0 && !element.closest("p"))
      .filter((element) => element.getBoundingClientRect().height < 44)
      .map((element) => element.textContent),
  );

test("the last MOT comparison and the message fit every screen size", async ({ page }) => {
  await compareLines(page);
  const mot = page.getByRole("region", { name: "Your quote and the last MOT" });
  await expect(mot.getByText("Looks like an MOT item")).toBeVisible();
  const lines = page.getByRole("group", { name: /^Line \d$/ });
  await expect(lines.first().getByText("Looks like this MOT item")).toBeVisible();
  await mot.getByRole("button", { name: "See the answer under each line" }).click();
  const heading = page.getByRole("heading", { name: "Lines on your quote" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  expect(await smallControls(page)).toEqual([]);
  await page.getByRole("button", { name: "Write the message" }).click();
  await expect(page.getByLabel("Your message")).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

for (const width of [360, 768, 1024, 1440]) {
  test(`every answer can be read at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await compareLines(page);
    // A device with large text also gets the narrow layout, so only the narrow one needs both sizes.
    for (const size of width === 360 ? ["100%", "200%"] : ["100%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      const tooWide = await page.evaluate(() => {
        const boxes = [
          document.documentElement,
          ...document.querySelectorAll("fieldset, [data-testid]"),
        ];
        return boxes
          .filter((box) => box.scrollWidth > box.clientWidth)
          .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}`);
      });
      expect(tooWide, `at ${size}`).toEqual([]);
    }
  });
}

test("the field that a person types in stays where it is when the answers go", async ({ page }) => {
  await compareLines(page);
  const field = page.getByLabel("What is it for? (optional)").nth(3);
  await field.scrollIntoViewIfNeeded();
  await field.focus();
  const before = (await field.boundingBox())!.y;
  await page.keyboard.type("s");
  await expect(page.getByTestId("line-match")).toHaveCount(0);
  await expect(page.getByTestId("quote-car")).toBeVisible();
  expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThanOrEqual(2);
});
