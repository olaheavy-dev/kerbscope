import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const AUDIT = {
  vehicle: {
    registrationNumber: "LD21 VWI",
    make: "VOLKSWAGEN",
    model: "GOLF LIFE",
    yearOfManufacture: 2021,
    colour: "SILVER",
    fuelType: "PETROL",
    engineCapacityCc: 1498,
    co2Emissions: 121,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-13",
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: "2021-03",
  },
  motHistory: ["2025-03-14", "2026-03-14"].map((completedDate, index) => ({
    testNumber: completedDate,
    completedDate,
    result: "PASSED",
    odometerMiles: 22_100 + index * 9_150,
    defects:
      index === 1
        ? [
            {
              text: "Nearside front tyre worn close to legal limit",
              severity: "ADVISORY",
              zone: "front_left_tyre",
              note: null,
            },
          ]
        : [],
    expiryDate: index === 0 ? "2026-03-13" : "2027-03-13",
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  })),
  motHistoryRead: true,
  recall: "Unknown",
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
};

async function openCard(page: Page) {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
  await page.goto("/");
  await page.getByLabel("Number plate", { exact: true }).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check this car" }).click();
  await page.getByRole("button", { name: "Report card" }).click();
  const card = page.getByRole("article", { name: "Report card for LD21 VWI" });
  await expect(card).toBeVisible();
  return card;
}

const expectNoAccessProblems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
};

for (const theme of ["light", "dark"] as const) {
  test(`the card and its window have no access problems (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const card = await openCard(page);
    await card.getByRole("checkbox", { name: /^Show the number plate/ }).check();
    await expect(card).toContainText("LD21 VWI");
    await expectNoAccessProblems(page);
    await card.getByRole("button", { name: "View details" }).click();
    await expect(page.getByRole("dialog")).toContainText("Ask the seller");
    await expectNoAccessProblems(page);
    await page.keyboard.press("Escape");
    await expect(card.getByRole("button", { name: "View details" })).toBeFocused();
  });
}

test("nothing is wider than a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const card = await openCard(page);
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width()).toBeLessThanOrEqual(320);
  await card.getByRole("button", { name: "View details" }).click();
  const region = page.getByRole("region", { name: "Details" });
  expect(await region.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
});

test("a card saves from the window as well as from the chat", async ({ page }) => {
  const card = await openCard(page);
  const saved = async (button: Locator) => {
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    return download.suggestedFilename();
  };
  expect(await saved(card.getByRole("button", { name: "Save as a picture" }))).toMatch(/\.png$/);
  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog");
  const name = await saved(whole.getByRole("button", { name: "Save as a PDF" }));
  expect(name).toMatch(/\.pdf$/);
  expect(name).not.toMatch(/ld21/i);
  await expect(whole).toContainText("Your card is ready, without the number plate.");
});
