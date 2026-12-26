import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

const AUDIT = {
  vehicle: {
    registrationNumber: "YP17 KRI",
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
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
  await page.goto("/cases/YP17KRI/card");
});

for (const [button, start] of [
  ["Save as a picture", "\x89PNG"],
  ["Save as a PDF", "%PDF"],
] as const) {
  test(`"${button}" gives a file`, async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: button }).click(),
    ]);
    const file = test.info().outputPath(download.suggestedFilename());
    await download.saveAs(file);
    const bytes = (await readFile(file)).toString("latin1");
    expect(bytes.slice(0, 4)).toBe(start);
    // The car, its pins and all the words: an empty card is far smaller.
    expect(bytes.length).toBeGreaterThan(100_000);
    await expect(page.getByRole("status")).toContainText("Your card is ready");
  });
}

test("stays on a narrow screen with very large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await expect(page.getByRole("article")).toBeVisible();
  await page.getByRole("checkbox", { name: "Show the number plate" }).check();
  const right = await page
    .locator("main *")
    .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
  expect(right).toBeLessThanOrEqual(360);
});
