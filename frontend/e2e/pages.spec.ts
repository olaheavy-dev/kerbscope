import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The home page asks which made-up cars it may offer. No backend runs here, so answer for it.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) =>
    // The car page has a made-up car, so it offers the others. The other pages act as with real records.
    route.fulfill({ json: { plates: page.url().includes("/cases/") ? SAMPLE_PLATES : [] } }),
  ),
);

// Every page of the product, so each is checked for accessibility, CSP violations and errors in
// light, dark and mobile, and compared with its screenshot. Add each new page here (with real ids
// for dynamic routes), then make its screenshots with `make screenshots-frontend`.
const SAMPLE_PLATES = [
  "YP17 KRI",
  "LD21 VWI",
  "MK15 CLI",
  "BD18 KMI",
  "SF14 HTI",
  "NK25 ZTI",
  "WN16 VDI",
  "LB20 EVI",
];

const PAGES = ["/", "/quote", "/cases/YP17KRI", "/a-page-that-does-not-exist"];

// WCAG 2.2 A and AA, as axe tags them.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const DETERMINISTIC_CASE_AUDIT = {
  vehicle: {
    registrationNumber: "YP17KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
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
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2025-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
      ],
      expiryDate: "2027-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2026-03-14T11:30:00Z",
    },
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "EURO 6 petrol/hybrid meets UK ULEZ standard (Euro 4+).",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "mock",
    motSource: "mock",
  },
};

declare global {
  interface Window {
    cspViolations: string[];
  }
}

test.beforeEach(async ({ page }) => {
  // The page compares MOT and tax dates with today, so today is fixed.
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  // Injected by the browser's debugger, so the page's own policy doesn't block it.
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });

  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(DETERMINISTIC_CASE_AUDIT),
    });
  });
});

function screenshotName(path: string) {
  return path === "/" ? "home" : path.slice(1).replaceAll("/", "-");
}

for (const path of PAGES) {
  test(`${path} is accessible and runs within its CSP`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(path);
    await page.waitForLoadState("networkidle");
    // The site starts dark whatever the system prefers, so the light project has to ask for light.
    if (testInfo.project.name === "light") {
      await page.evaluate(() => {
        document.documentElement.dataset.theme = "light";
      });
      await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 247, 249)");
    }

    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length }))).toEqual(
      [],
    );
    expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
    expect(errors).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    // Compared only in Playwright's Linux image (see playwright.config.ts).
    // Allow minor cross-architecture (arm64 vs x86_64) Skia subpixel rounding on WebP/blur filters.
    await expect(page).toHaveScreenshot(`${screenshotName(path)}.png`, {
      fullPage: true,
      maxDiffPixelRatio: 0.01,
    });
  });
}
