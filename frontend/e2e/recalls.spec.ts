import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./when-stuck";

const recall = (number: number, more: object = {}) => ({
  number: `R/2021/32${number}`,
  launchedOn: "2021-09-10",
  listedFor: ["GOLF", "GOLF 8"],
  defect:
    "The bolted connection of the pull rod between the electromechanical brake servo and brake pedal may come loose resulting in a loss of all service braking ability.",
  remedy:
    "Vehicles are not to be driven and the bolted connection of the input rod between the electromechanical brake servo and brake pedal must be checked and if necessary retightened.",
  vehicleCount: 145,
  saysDoNotDrive: false,
  hasBuildDates: true,
  ...more,
});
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
  modelRecalls: {
    status: "Ready",
    model: "GOLF",
    readOn: "2026-12-24",
    items: [
      recall(0, { saysDoNotDrive: true }),
      recall(1, { hasBuildDates: false, vehicleCount: null }),
      ...[2, 3, 4, 5, 6, 7, 8].map((number) => recall(number)),
    ],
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

async function openCard(page: Page, change: object = {}) {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: { ...AUDIT, ...change } }),
  );
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "Safety recalls" }).click();
  const card = page.getByRole("article", { name: "Recalls for LD21 VWI" });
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
    await expectNoAccessProblems(page);
    await card.getByRole("button", { name: "View details (9)" }).click();
    await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(9);
    await expectNoAccessProblems(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(card.getByRole("button", { name: "View details (9)" })).toBeFocused();
  });
}

for (const theme of ["light", "dark"] as const) {
  for (const recall of ["Outstanding", "NoneOutstanding"] as const) {
    test(`the card can be read when DVSA says ${recall} (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      const card = await openCard(page, { recall });
      await expect(card).toContainText(
        recall === "Outstanding" ? "Find out which recall it is" : "shows no recall",
      );
      await expectNoAccessProblems(page);
    });
  }
}

for (const theme of ["light", "dark"] as const) {
  test(`with no recall in the list, the card gives the day of the list (${theme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.setViewportSize({ width: 320, height: 640 });
    const card = await openCard(page, { modelRecalls: { ...AUDIT.modelRecalls, items: [] } });
    await expect(card).toContainText("There may still be one");
    await expect(card).toContainText("From DVSA's recall file, read on 24 December 2026");
    await expectNoAccessProblems(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
}

test("nothing is wider than a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const card = await openCard(page);
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width()).toBeLessThanOrEqual(320);
  await card.getByRole("button", { name: "View details (9)" }).click();
  const region = page.getByRole("region", { name: "Details" });
  expect(await region.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
});

test("a card that the assistant chose says which car it is about", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: { toAgentId: "mot-history-analyst", reasonCode: "ai-chosen" },
        status: "Completed",
        summary: "",
        showsRecallCard: true,
        toolReceipts: [],
        citations: [],
      },
    }),
  );
  // Tall enough that the bar at the bottom covers none of the card.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 3000 });
  const first = await openCard(page);
  await expect(first).not.toContainText("For another car");
  await page.getByLabel(/^Ask about/).fill("Any recalls on my Polo?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const card = page.getByRole("article", { name: "Recalls for LD21 VWI 2" });
  await expect(card).toContainText(
    "This is about the Volkswagen Golf Life, LD21 VWI. For another car, type its number plate.",
  );
  await expectNoAccessProblems(page);
  await expect(card).toHaveScreenshot("recall-card-from-assistant.png");
});
