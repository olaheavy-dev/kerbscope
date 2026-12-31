import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { wholeWindow } from "./whole-window";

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

const card = (page: Page) => page.getByRole("article", { name: / compared$/ });
const details = (page: Page) => page.getByRole("dialog");

/** Opens the chat. The page before it is where Back leads. */
async function openChat(page: Page) {
  await page.goto("/privacy");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
}

/** Two plates in one message start the comparison. */
async function compareTyped(page: Page) {
  await openChat(page);
  await page.getByLabel(/number plate$/).fill("YP17 KRI or LD21 VWI?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(card(page)).toContainText("2021 Volkswagen Golf Life");
}

/** Checks the first car, then asks to compare it from its result. */
async function compareFromResult(page: Page, plate: string) {
  await openChat(page);
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "Compare with another car" }).click();
  await page.getByLabel("The other car's number plate").fill(plate);
  await page.getByRole("button", { name: "Compare", exact: true }).click();
}

async function openDetails(page: Page) {
  await compareTyped(page);
  await card(page).getByRole("button", { name: "View details" }).click();
  await expect(details(page)).toBeVisible();
}

const expectNoAccessProblems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
};

/** The chat has a step of its own, so Back shows the home page, and then the page before it (#526). */
async function expectHomeThenPrivacy(page: Page) {
  await expect(page.getByRole("heading", { name: "What do you need help with?" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/privacy$/);
}

test("from one car's result to two cars in the chat, with no plate in the address", async ({
  page,
}) => {
  await compareFromResult(page, "AB12 CDE");
  await expect(page.getByLabel("The other car's number plate")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(card(page)).toHaveCount(0);

  await page.getByLabel("The other car's number plate").fill("ld21vwi");
  await page.keyboard.press("Enter");
  await expect(card(page)).toContainText("2017 Ford Fiesta Zetec");
  await expect(card(page)).toContainText("2021 Volkswagen Golf Life");
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/chat");
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toMatch(/ld21|yp17/i);
  await expectNoAccessProblems(page);
});

test("the card of two cars looks as approved", async ({ page }) => {
  await compareTyped(page);
  await wholeWindow(page);
  await expect(card(page)).toHaveScreenshot("compare-card.png");
});

test("the details open over the chat, and every way to close them leads back", async ({ page }) => {
  await openDetails(page);
  const opener = card(page).getByRole("button", { name: "View details" });
  await expect(details(page).getByRole("button", { name: "Close" })).toBeFocused();
  await expect(details(page)).toContainText("Ask both sellers");
  await expectNoAccessProblems(page);
  await expect(page).toHaveScreenshot("compare-details.png");

  await page.keyboard.press("Escape");
  await expect(details(page)).toBeHidden();
  await expect(opener).toBeFocused();

  await opener.click();
  await page.goBack();
  await expect(details(page)).toBeHidden();
  await expect(card(page)).toBeVisible();

  // Forward goes to the old step, where nothing opens, so the page goes back from it by itself.
  await page.goForward();
  await expect.poll(() => page.evaluate(() => history.state?.kerbscopeWindow ?? 0)).toBe(0);
  await expect(details(page)).toBeHidden();
  await expect(card(page)).toBeVisible();

  await opener.click();
  await details(page).getByRole("button", { name: "Close" }).click();
  await expect(details(page)).toBeHidden();
  await expect(card(page)).toBeVisible();
  // Each window took its own step with it, so one Back now leaves the chat.
  await page.goBack();
  await expectHomeThenPrivacy(page);
});

// The browser says that a window closed a moment after it is gone. Back in that moment must not be lost (#320).
const WAYS_TO_CLOSE: Record<string, (page: Page) => Promise<void>> = {
  "the close button": (page) => details(page).getByRole("button", { name: "Close" }).click(),
  Escape: (page) => page.keyboard.press("Escape"),
  "a press beside it": (page) => page.mouse.click(5, 300),
};
for (const [way, close] of Object.entries(WAYS_TO_CLOSE)) {
  test(`Back leaves the chat straight after ${way} closes the details`, async ({
    page,
    viewport,
  }) => {
    test.skip(
      way === "a press beside it" && viewport!.width < 640,
      "The details fill a phone, so nothing is beside them.",
    );
    await openDetails(page);
    await close(page);
    await page.goBack();
    await expectHomeThenPrivacy(page);
  });
}

test("Back in the same moment as Close leaves the chat", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "WebKit joins two steps back that one script takes.");
  await openDetails(page);
  await details(page)
    .getByRole("button", { name: "Close" })
    .evaluate((button: HTMLButtonElement) => {
      button.click();
      window.history.back();
    });
  await expectHomeThenPrivacy(page);
});

test("the details can open again before the browser says that they closed", async ({ page }) => {
  await openDetails(page);
  await card(page)
    .getByRole("button", { name: "View details", includeHidden: true })
    .evaluate((opener: HTMLButtonElement) =>
      window.addEventListener("popstate", () => opener.click(), { once: true }),
    );
  await details(page).getByRole("button", { name: "Close" }).click();
  await expect(details(page)).toContainText("Ask both sellers");
  await page.goBack();
  await expect(details(page)).toBeHidden();
  await expect(card(page)).toBeVisible();
});

test("a press beside the details closes them, but a selection that ends there does not", async ({
  page,
  viewport,
}) => {
  test.skip(viewport!.width < 640, "The details fill a phone, so nothing is beside them.");
  await openDetails(page);
  const line = (await details(page).getByText("Not checked").boundingBox())!;
  await page.mouse.move(line.x + 40, line.y + 5);
  await page.mouse.down();
  await page.mouse.move(5, line.y + 5, { steps: 4 });
  await page.mouse.up();
  await expect(details(page)).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(details(page)).toBeHidden();
});

test("the keyboard focus shows on the part that scrolls", async ({ page }) => {
  await openDetails(page);
  await page.keyboard.press("Tab");
  const area = details(page).getByRole("region", { name: "Details" });
  await expect(area).toBeFocused();
  await expect(area).toHaveCSS("outline-offset", "-2px");
});

test("the details stay in place while the person reads them", async ({ page }) => {
  await openDetails(page);
  const place = await page.evaluate(() => window.scrollY);
  await details(page).getByRole("region", { name: "Details" }).press("End");
  await expect(details(page).getByText(/^Sample data, not a real car/)).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(place);
});

test("one of the two cars can be changed", async ({ page }) => {
  await page.goto("/");
  // Enter does nothing until the page is ready (#305).
  await expect(page.locator("form button[type=submit]")).toBeEnabled();
  await page.getByLabel(/^Ask a question/).fill("YP17 KRI or LD21 VWI?");
  await page.keyboard.press("Enter");
  await card(page).getByRole("button", { name: "Change a car" }).click();
  await expect(page.getByLabel("First car's number plate")).toHaveValue("YP17 KRI");
  await page.getByLabel("First car's number plate").fill("AB12 CDE");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByLabel("First car's number plate")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("First car's number plate").fill("BD18 KMI");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("article", { name: "Astra and Golf Life compared" })).toBeFocused();
  // The first comparison stays in the conversation.
  await expect(card(page)).toHaveCount(2);
});

test("the checks stand side by side at 360 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openDetails(page);
  const cells = details(page).locator('[data-check="Last MOT result"] .grid > div');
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
  await compareTyped(page);
  const plate = card(page).getByText("LD21 VWI");
  expect((await plate.boundingBox())!.height).toBeLessThan(40);
  const [box, column] = [
    (await plate.boundingBox())!,
    (await card(page).getByRole("region", { name: "2021 Volkswagen Golf Life" }).boundingBox())!,
  ];
  expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width);
});

test("stays on a narrow screen with very large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openDetails(page);
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await expect(details(page).getByRole("button", { name: "Close" })).toBeInViewport();
  const right = await page
    .locator("main *")
    .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
  expect(right).toBeLessThanOrEqual(360);
});
