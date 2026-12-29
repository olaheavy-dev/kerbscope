import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { PART_DRAWINGS } from "../src/components/partDrawings";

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
    defects: [],
    expiryDate: index === 0 ? "2026-03-13" : "2027-03-13",
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  })),
  motHistoryRead: true,
  recall: "Unknown",
  similarCars: {
    status: "Ready",
    model: "GOLF",
    age: 5,
    year: 2025,
    tests: 46_327,
    failed: 5_537,
    allTests: 2_148_586,
    allFailed: 332_505,
    milesLow: 31_700,
    milesHigh: 57_200,
    parts: [
      { part: "tyres", failed: 2_357 },
      { part: "suspension", failed: 942 },
      { part: "brakes", failed: 934 },
      { part: "view", failed: 500 },
      { part: "belts", failed: 20 },
    ],
    byAge: [3, 4, 5, 6, 7, 8].map((age) => ({
      age,
      tests: 1000,
      failed: 60 + age * 15,
      allTests: 1000,
      allFailed: 80 + age * 18,
    })),
  },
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

async function openCard(page: Page, similarCars: object = AUDIT.similarCars) {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: { ...AUDIT, similarCars } }),
  );
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "Similar cars" }).click();
  const card = page.getByRole("article", { name: "Similar cars for LD21 VWI" });
  await expect(card).toBeVisible();
  return card;
}

const expectNoAccessProblems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
};

test("the card, its window and the viewing checklist look as approved", async ({ page }) => {
  // Tall enough for all of it: a short screen cuts it, or puts the Ask bar over it.
  await page.setViewportSize({ ...page.viewportSize()!, height: 1800 });
  const card = await openCard(page);
  await expect(card).toHaveScreenshot("similar-cars.png", { maxDiffPixelRatio: 0.01 });
  for (const [name, picture] of [
    ["View details", "similar-cars-window.png"],
    ["Viewing checklist", "viewing-checklist.png"],
  ] as const) {
    await card.getByRole("button", { name }).click();
    if (name === "Viewing checklist") {
      // One box with a tick, and the others empty.
      await page.getByRole("dialog").getByRole("checkbox").first().check();
      await page.mouse.move(0, 0);
    }
    await expect(page).toHaveScreenshot(picture, { maxDiffPixelRatio: 0.01 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`the card and its windows have no access problems (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const card = await openCard(page);
    await expect(card).toContainText("About 1 in 8 failed their MOT first time");
    await expectNoAccessProblems(page);
    for (const name of ["View details", "Viewing checklist"]) {
      await card.getByRole("button", { name }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoAccessProblems(page);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
      await expect(card.getByRole("button", { name })).toBeFocused();
    }
  });

  test(`the card can be read when there is nothing to compare (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const card = await openCard(page, { status: "TooFewTests" });
    await expect(card).toContainText("We found too few cars like this one");
    await expectNoAccessProblems(page);
  });
}

test("nothing is wider than a small phone, and a far mileage stays inside", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // This car's 31,250 miles are far above the others.
  const card = await openCard(page, { ...AUDIT.similarCars, milesLow: 1_600, milesHigh: 4_400 });
  await expect(card).toContainText("Mileage: high for its age");
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width()).toBeLessThanOrEqual(320);
  const [low, high] = await Promise.all(
    ["2,000", "4,000"].map((text) => card.getByText(text, { exact: true }).boundingBox()),
  );
  expect(low!.x + low!.width).toBeLessThanOrEqual(high!.x);
  await card.getByRole("button", { name: "View details" }).click();
  const region = page.getByRole("region", { name: "Details" });
  expect(await region.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
});

// Every card names only a few parts, so this copies the real icon and the real tile of one, and gives each copy
// another drawing. The sizes are those that the site uses: an answer, the price points, and the tiles.
test("the family of car part icons, at each size in use", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 1200 });
  const card = await openCard(page);
  await card.getByRole("list", { name: "Parts they failed on" }).evaluate((list, drawings) => {
    const tile = list.querySelector("[data-icon-tile]")!;
    const icon = tile.querySelector("svg")!;
    const copy = (part: string, d: string, size: string) => {
      const one = icon.cloneNode(true) as SVGElement;
      one.dataset.part = part;
      one.setAttribute("class", size);
      one.querySelector("path")!.setAttribute("d", d);
      return one;
    };
    const family = document.createElement("div");
    family.id = "family";
    family.className = "bg-bg-secondary text-text-primary flex flex-col gap-1.5 p-3";
    for (const [part, d] of Object.entries(drawings)) {
      const row = document.createElement("div");
      row.className = "flex items-center gap-3";
      const name = document.createElement("span");
      name.className = "flex-1 text-base";
      name.textContent = part;
      const blue = tile.cloneNode() as HTMLElement;
      blue.append(copy(part, d, "h-6 w-6"));
      const graded = ["danger", "warning"].map((tone) => {
        const square = document.createElement("span");
        square.className = `grid h-12 w-12 shrink-0 place-items-center rounded-md bg-status-${tone}/10 text-status-${tone}`;
        square.append(copy(part, d, "h-6 w-6"));
        return square;
      });
      row.append(
        name,
        ...["h-5 w-5", "h-5.5 w-5.5", "h-6 w-6"].map((size) => copy(part, d, size)),
        blue,
        ...graded,
      );
      family.append(row);
    }
    document.body.replaceChildren(family);
  }, PART_DRAWINGS);
  // A change to one small icon used to fit inside the allowance for the whole sheet (#389).
  await expect(page.locator("#family")).toHaveScreenshot("car-part-icons.png", {
    maxDiffPixels: 0,
  });
});
