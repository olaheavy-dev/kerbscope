import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { bonnetOnPage } from "../journeys/paint-pixels";

// A checked car has the colour that DVLA records (#383).

const audit = (colour: string) => ({
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA ZETEC",
    yearOfManufacture: 2017,
    colour,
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
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: ["2025-03-14", "2026-03-14"].map((completedDate, index) => ({
    testNumber: completedDate,
    completedDate,
    result: "PASSED",
    odometerMiles: 42_100 + index * 9_150,
    defects: [
      {
        text: "Nearside front brake disc worn, pitted or scored",
        severity: "ADVISORY",
        zone: "front_left_brake",
      },
      {
        text: "Offside Rear Coil spring fractured or broken",
        severity: "MAJOR",
        zone: "rear_right_suspension",
      },
    ],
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

const WORDS = "An illustration, not this car.";
const PAINT_WORDS = "The paint is close to the colour that DVLA records.";
const MODEL = "ford-fiesta";

async function check(page: Page, colour: string) {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: audit(colour) }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  return page.getByRole("article", { name: "Result for YP17 KRI" });
}

async function openWindow(page: Page, colour: string) {
  const result = await check(page, colour);
  await result.getByRole("button", { name: /^View details/ }).click();
  const car = page.getByRole("dialog").getByRole("region", { name: "The car", exact: true });
  const picture = car.getByTestId("stage-visual-hero-cutout");
  await expect(picture).toBeVisible();
  return { car, picture, paint: car.getByTestId("car-paint") };
}

for (const colour of ["WHITE", "BLACK", "SILVER", "YELLOW", "RED", "GREEN", "UNKNOWN"]) {
  test(`${colour}: the car has its paint, its marks and its words`, async ({ page }) => {
    const { car, paint } = await openWindow(page, colour);
    await expect(paint).toBeVisible();
    const known = colour !== "UNKNOWN";
    await expect(car).toContainText(known ? `${WORDS} ${PAINT_WORDS}` : WORDS);
    if (!known) await expect(car).not.toContainText("The paint is");
    await page.waitForLoadState("networkidle");
    await expect(car).toHaveScreenshot(`car-${colour.toLowerCase()}.png`, {
      maxDiffPixelRatio: 0.005,
    });
  });
}

test("the bonnet is red for a red car, and grey for a car of many colours", async ({ page }) => {
  const { picture, paint } = await openWindow(page, "RED");
  await expect(paint).toBeVisible();
  const [r, g, b] = await bonnetOnPage(picture, MODEL);
  expect(r - Math.max(g, b)).toBeGreaterThan(60);

  const many = await openWindow(page, "MULTI-COLOUR");
  await expect(many.paint).toBeVisible();
  const grey = await bonnetOnPage(many.picture, MODEL);
  expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(20);
});

test("the car stays whole and grey when the file with its paint does not load", async ({
  page,
}) => {
  // The paint area is the only car picture that does not go through Next.js's image address.
  await page.route("**/_next/static/media/ford-fiesta*", (route) => route.abort());
  const { picture, car } = await openWindow(page, "RED");
  await picture.evaluate((image: HTMLImageElement) => image.decode());
  const grey = await bonnetOnPage(picture, MODEL);
  expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(20);
  await expect(car).toContainText(WORDS);
  await expect(car).not.toContainText("The paint is");
  await expect(car).toHaveScreenshot("no-paint-file.png", { maxDiffPixelRatio: 0.005 });
});

test("a card still saves, with a grey car, when the file with its paint does not load", async ({
  page,
}) => {
  // The card also reads the grey picture from there, under the same name. The file with the paint is the small one.
  let blocked = 0;
  await page.route("**/_next/static/media/ford-fiesta*", async (route) => {
    const response = await route.fetch();
    if ((await response.body()).length > 15_000) return route.fulfill({ response });
    blocked += 1;
    return route.abort();
  });
  const result = await check(page, "RED");
  await result.getByRole("button", { name: "Report card" }).click();
  const card = page.getByRole("article", { name: "Report card for YP17 KRI" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Save as a picture" }).click(),
  ]);
  await expect(card).toContainText("The picture is an illustration, not this car.");
  await expect(card).not.toContainText("The paint is");
  const path = test.info().outputPath("card.png");
  await download.saveAs(path);
  expect(blocked).toBeGreaterThan(0);
  expect(await readFile(path)).toMatchSnapshot("saved-card-no-paint.png", {
    maxDiffPixelRatio: 0.01,
  });
});

test("no colour shows without the picture", async ({ page }) => {
  await page.route("**/_next/image*", (route) => route.abort());
  const { car, paint } = await openWindow(page, "RED");
  await expect(car.getByRole("button", { name: /^Inspect MOT defect 1/ })).toBeVisible();
  await expect(paint).toBeHidden();
  await expect(car).toContainText(WORDS);
  await expect(car).not.toContainText("The paint is");
});

test("the paint stays with forced colours and in print", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const { picture, paint } = await openWindow(page, "RED");
  await expect(paint).toBeVisible();
  const forced = await bonnetOnPage(picture, MODEL);
  expect(forced[0] - Math.max(forced[1], forced[2])).toBeGreaterThan(60);
  await expect(paint).toHaveCSS("print-color-adjust", "exact");
});

test("the saved picture has the same paint as the card on the page", async ({ page }) => {
  const result = await check(page, "RED");
  await result.getByRole("button", { name: "Report card" }).click();
  const card = page.getByRole("article", { name: "Report card for YP17 KRI" });
  await expect(card).toContainText(PAINT_WORDS);
  await expect(card.getByTestId("car-paint")).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Save as a picture" }).click(),
  ]);
  const path = test.info().outputPath("card.png");
  await download.saveAs(path);
  const file = await readFile(path);
  await expect(card).toHaveScreenshot("report-card-red.png", { maxDiffPixelRatio: 0.01 });
  expect(file).toMatchSnapshot("saved-card-red.png", { maxDiffPixelRatio: 0.01 });
});

for (const colour of ["WHITE", "BLACK"]) {
  test(`the report card of a ${colour.toLowerCase()} car`, async ({ page }) => {
    const result = await check(page, colour);
    await result.getByRole("button", { name: "Report card" }).click();
    const card = page.getByRole("article", { name: "Report card for YP17 KRI" });
    await expect(card.getByTestId("car-paint")).toBeVisible();
    await expect(card).toHaveScreenshot(`report-card-${colour.toLowerCase()}.png`, {
      maxDiffPixelRatio: 0.01,
    });
  });
}

test("the words beside the car fit a small phone with very large letters", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const { car } = await openWindow(page, "RED");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  const words = car.getByTestId("vehicle-illustration-caption");
  await expect(words).toHaveText(`${WORDS} ${PAINT_WORDS}`);
  const fits = await words.evaluate((element) => {
    const { left, right } = element.getBoundingClientRect();
    return element.scrollWidth <= element.clientWidth && left >= 0 && right <= window.innerWidth;
  });
  expect(fits).toBe(true);
});

test("the marks and the words have no access problem on a yellow car", async ({ page }) => {
  await openWindow(page, "YELLOW");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
});
