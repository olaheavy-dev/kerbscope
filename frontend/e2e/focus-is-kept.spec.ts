import { expect, type Page, test } from "@playwright/test";

const auditOf = (registrationNumber: string) => ({
  vehicle: {
    registrationNumber,
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "SILVER",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "unknown",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-14",
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2027-03-14",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2026-03-14T10:00:00Z",
    },
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "Euro 6",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: { vehicleSource: "live-production", motSource: "live" },
});

const box = (page: Page) => page.getByLabel(/^Ask (a question|about this car), or type/);
const turns = (page: Page) => page.getByTestId("chat-turn");

/** Checks a car and holds the answer back. Gives the step that lets the answer go. */
async function startCheck(page: Page, plate: string, how: "button" | "Enter") {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.unroute("**/api/v1/vehicles/audit");
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await released;
    await route.fulfill({ json: auditOf(plate) });
  });
  await box(page).fill(plate);
  if (how === "Enter") await box(page).press("Enter");
  else await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("button", { name: "Checking", exact: true })).toBeDisabled();
  return release;
}

// No backend runs here, so answer for it.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.goto("/");
  await page.waitForLoadState("networkidle");
});

// The colours change nothing here, so a laptop and a phone are enough.
test.skip(({ colorScheme }) => colorScheme === "dark");

for (const how of ["button", "Enter"] as const) {
  for (const car of ["first", "second"] as const) {
    test(`words typed after going into the box are kept: ${car} car, ${how}`, async ({
      page,
      hasTouch,
    }) => {
      if (car === "second") {
        (await startCheck(page, "AB12CDE", how))();
        await expect(turns(page)).toHaveCount(1);
      }
      const release = await startCheck(page, "YP17KRI", how);
      if (hasTouch) await box(page).tap();
      else await box(page).click();
      release();
      await expect(turns(page)).toHaveCount(car === "first" ? 1 : 2);

      await page.keyboard.type("Is it a good car?");
      await expect(box(page)).toHaveValue("Is it a good car?");
      await expect(box(page)).toBeFocused();
    });
  }

  test(`the focus goes to the result when the person only started the check: ${how}`, async ({
    page,
  }) => {
    (await startCheck(page, "YP17KRI", how))();
    await expect(turns(page)).toBeFocused();
    await expect(box(page)).toHaveValue("");
  });
}

test("a key that writes nothing does not count as going into the box", async ({ page }) => {
  const release = await startCheck(page, "YP17KRI", "Enter");
  // Ctrl alone silences some screen readers.
  for (const key of ["Control", "Shift", "Escape"]) await page.keyboard.press(key);
  release();
  await expect(turns(page)).toBeFocused();
});
