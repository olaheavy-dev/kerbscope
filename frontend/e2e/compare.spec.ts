import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const audit = (plate: string, make: string, model: string, year: number, defects: object[]) => ({
  vehicle: {
    registrationNumber: plate,
    make,
    model,
    yearOfManufacture: year,
    colour: "BLUE",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-13",
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: `${year}-03`,
  },
  motHistory: ["2025-03-14", "2026-03-14"].map((completedDate, index) => ({
    testNumber: completedDate,
    completedDate,
    result: "PASSED",
    odometerMiles: 42_100 + index * 9_150,
    defects,
    expiryDate: index === 0 ? "2026-03-13" : "2027-03-13",
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  })),
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
});
const CARS: Record<string, object> = {
  YP17KRI: audit("YP17 KRI", "FORD", "FIESTA ZETEC", 2017, [
    {
      text: "Nearside front brake disc worn, pitted or scored",
      severity: "ADVISORY",
      zone: "front_left_brake",
    },
  ]),
  BD18KMI: audit("BD18 KMI", "VAUXHALL", "ASTRA", 2018, []),
  LD21VWI: audit("LD21 VWI", "VOLKSWAGEN", "GOLF LIFE", 2021, []),
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => {
    const car = CARS[route.request().postDataJSON().registrationNumber];
    return car
      ? route.fulfill({ json: car })
      : route.fulfill({ status: 404, json: { title: "Not found", status: 404 } });
  });
});

const cars = (page: Page) => page.getByRole("article", { name: "Two cars side by side" });

async function compareFromCarPage(page: Page, plate: string) {
  await page.goto("/cases/YP17KRI");
  await page.getByRole("button", { name: "Compare with another car" }).click();
  const box = page.getByLabel("The other car's number plate");
  await expect(box).toBeFocused();
  await box.fill(plate);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
}

test("from the car page to two cars, with no plate in the address", async ({ page }) => {
  await compareFromCarPage(page, "AB12 CDE");
  await expect(page.getByLabel("The other car's number plate")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2017 Ford Fiesta Zetec");

  await page.getByLabel("The other car's number plate").fill("ld21vwi");
  await page.keyboard.press("Enter");
  await expect(cars(page)).toContainText("2017 Ford Fiesta Zetec");
  await expect(cars(page)).toContainText("2021 Volkswagen Golf Life");
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/compare");
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toMatch(/ld21|yp17/i);

  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
  await expect(page).toHaveScreenshot("compare-two-cars.png", {
    fullPage: true,
    maxDiffPixelRatio: 0.01,
  });

  await page.reload();
  await expect(page.getByLabel("First car's number plate")).toBeVisible();
  await expect(cars(page)).toHaveCount(0);
});

test("from the chat, and back to the same conversation", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Number plate", { exact: true }).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check this car" }).click();
  await page.getByRole("button", { name: "Compare with another car" }).click();
  const form = page.getByRole("article", { name: "Compare form" });
  await form.getByLabel("The other car's number plate").fill("LD21 VWI");
  await form.getByRole("button", { name: "Compare" }).click();
  await expect(cars(page)).toBeVisible();
  await page.getByRole("link", { name: "Back to chat" }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
});

test("one of the two cars can be changed", async ({ page }) => {
  await page.goto("/compare");
  await page.getByLabel("First car's number plate").fill("YP17 KRI");
  await page.getByLabel("Second car's number plate").fill("LD21 VWI");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(cars(page)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await page.getByRole("button", { name: "Change a car" }).click();
  await expect(page.getByLabel("First car's number plate")).toHaveValue("YP17 KRI");
  await page.getByLabel("First car's number plate").fill("AB12 CDE");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByLabel("First car's number plate")).toHaveAttribute("aria-invalid", "true");
  // Both cars stay on the page until there is a new pair.
  await expect(cars(page)).toContainText("Fiesta");

  await page.getByLabel("First car's number plate").fill("BD18 KMI");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(cars(page)).toContainText("2018 Vauxhall Astra");
  await expect(cars(page)).toContainText("Golf Life");
  await expect(cars(page)).not.toContainText("Fiesta");
  await expect(page.getByLabel("First car's number plate")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("the checks stand side by side at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await compareFromCarPage(page, "LD21 VWI");
  const cells = cars(page).locator('[data-check="Last MOT"] .grid > div');
  await expect(cells).toHaveCount(2);
  const [first, second] = [
    (await cells.nth(0).boundingBox())!,
    (await cells.nth(1).boundingBox())!,
  ];
  expect(second.y).toBe(first.y);
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("a number plate stays on one line at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await compareFromCarPage(page, "LD21 VWI");
  const plate = cars(page).getByText("LD21 VWI");
  expect((await plate.boundingBox())!.height).toBeLessThan(40);
  const [box, column] = [
    (await plate.boundingBox())!,
    (await cars(page).getByRole("region", { name: "2021 Volkswagen Golf Life" }).boundingBox())!,
  ];
  expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width);
});

test("stays on a narrow screen with very large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await compareFromCarPage(page, "LD21 VWI");
  await expect(cars(page)).toBeVisible();
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  const right = await page
    .locator("main *")
    .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
  expect(right).toBeLessThanOrEqual(360);
});
