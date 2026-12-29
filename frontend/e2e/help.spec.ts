import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { car, motTest } from "../src/lib/reportCard/testing/cars";

// "Talk to a person" (#286), closed under a car and open after a rights answer. The answers are prepared.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const AUDIT = car({
  vehicle: {
    registrationNumber: "LD21 VWI",
    make: "VOLKSWAGEN",
    model: "GOLF LIFE",
    yearOfManufacture: 2021,
    colour: "SILVER",
    fuelType: "PETROL",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    motExpiryDate: "2027-04-04",
    markedForExport: false,
  },
  motHistory: [
    motTest("2026-04-05", {
      testNumber: "1",
      expiryDate: "2027-04-04",
      result: "PASSED",
      odometerMiles: 26_890,
      odometerUnit: "mi",
      odometerAvailable: true,
      defects: [],
    }),
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
});

async function open(page: Page) {
  // Tall enough that the bars that stick to the window never lie over a picture.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 2400 });
  await page.clock.setFixedTime("2026-12-28T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
  await page.route("**/api/v1/verifiers/cra-window", (route) =>
    route.fulfill({
      json: {
        tier: "ShortTermRightToReject",
        lastDayToReject: "2027-01-20",
        lastDayOfSixMonths: "2027-06-21",
      },
    }),
  );
  await page.goto("/");
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
}

test("closed under a car, as one quiet row", async ({ page }) => {
  await open(page);
  await page.getByLabel(/number plate$/).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const help = page
    .getByRole("article", { name: "Result for LD21 VWI" })
    .locator("details", { hasText: "Is a record wrong?" });
  await expect(help).toBeVisible();
  await expectAccessible(page);
  await expect(help).toHaveScreenshot("help-closed.png", { maxDiffPixelRatio: 0.01 });

  await help.locator("summary").click();
  await help.getByRole("radio", { name: "Northern Ireland" }).check();
  await expectAccessible(page);
  await expect(help).toHaveScreenshot("help-record-open.png", { maxDiffPixelRatio: 0.01 });
});

test("open after a rights answer, with the answer first", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Your rights" }).click();
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const questions = page.getByRole("dialog");
  await questions.getByLabel("A dealer").check();
  await questions.getByLabel("When did you get the car?").fill("2026-12-21");
  await questions.getByLabel("When did you first notice the fault?").fill("2026-12-27");
  await questions.getByLabel("PCP finance").check();
  await questions.getByRole("button", { name: "Check your rights" }).click();
  const card = page.getByRole("article", { name: "Your rights" });
  await expect(card.getByText("Who to ask")).toBeVisible();
  await page.goBack();
  await expect(questions).toBeHidden();
  const help = card.getByRole("region", { name: "Talk to a person" });
  await help.getByRole("radio", { name: "England" }).check();
  await expectAccessible(page);
  await expect(card).toHaveScreenshot("help-open.png", { maxDiffPixelRatio: 0.01 });

  await help.locator("summary", { hasText: "A car on finance" }).click();
  await expectAccessible(page);
  await expect(help).toHaveScreenshot("help-row-open.png", { maxDiffPixelRatio: 0.01 });
});
