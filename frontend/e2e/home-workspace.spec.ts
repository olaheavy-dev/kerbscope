import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const MOCK_AUDIT_PAYLOAD = {
  vehicle: {
    registrationNumber: "YP17KRB",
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
      completedDate: "2024-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2025-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2025-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
      ],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T11:30:00Z",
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
    vehicleSource: "live-production",
    motSource: "live",
  },
};

test("Idle Home has no horizontal overflow and 44px minimum interactive targets", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  const smallTargets = await page.evaluate(() => {
    const interactive = Array.from(document.querySelectorAll("button, a, input"));
    return interactive
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.height < 44;
      })
      .map((el) => ({
        tag: el.tagName,
        label: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
        height: Math.round(el.getBoundingClientRect().height),
      }));
  });

  expect(smallTargets).toEqual([]);
});

test("Active 40/60 Split stage renders cleanly with WCAG 2.2 AA in Dark and Light modes", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_AUDIT_PAYLOAD),
    });
  });

  await page.route("**/api/v1/verifiers/quote-math", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        subtotalExVatGbp: 365,
        vatAmountGbp: 73,
        totalIncVatGbp: 438,
        unmatchedExVatGbp: 145,
        potentialSavingsIncVatGbp: 174,
      }),
    });
  });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.emulateMedia({ reducedMotion: "reduce" });

  await page.getByLabel("UK vehicle registration").fill("YP17 KRB");
  await page.getByRole("button", { name: "Start vehicle check" }).click();

  await expect(page.getByRole("region", { name: "3D vehicle showroom stage" })).toBeVisible();
  await expect(page.getByText("Vehicle check summary")).toBeVisible();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  const darkAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    darkAxe.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length })),
  ).toEqual([]);

  // Toggle to Cool Chalk Light mode and verify WCAG 2.2 AA contrast.
  await page.getByRole("button", { name: "Switch to light theme" }).first().click();
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 247, 249)");

  const lightAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    lightAxe.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length })),
  ).toEqual([]);
});

test("Active 40/60 Split shows side by side at 768px and 3D showroom first at 390px", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_AUDIT_PAYLOAD),
    });
  });

  await page.route("**/api/v1/verifiers/quote-math", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        subtotalExVatGbp: 220,
        vatAmountGbp: 44,
        totalIncVatGbp: 264,
        unmatchedExVatGbp: 145,
        potentialSavingsIncVatGbp: 174,
      }),
    });
  });

  await page.setViewportSize({ width: 768, height: 600 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("UK vehicle registration").fill("YP17 KRB");
  await page.getByRole("button", { name: "Start vehicle check" }).click();

  const chat = page.getByRole("region", { name: "Vehicle audit conversation" });
  const stage = page.getByRole("region", { name: "3D vehicle showroom stage" });
  await expect(stage).toBeVisible();

  const tabletChatBox = await chat.boundingBox();
  const tabletStageBox = await stage.boundingBox();
  expect(tabletChatBox).not.toBeNull();
  expect(tabletStageBox).not.toBeNull();
  expect(tabletStageBox!.x).toBeGreaterThan(tabletChatBox!.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Bottom tray content (OGL attribution link) remains reachable via stage scroll at 768x600.
  const oglLink = stage.getByRole("link", { name: "Open Government Licence v3.0" });
  await oglLink.scrollIntoViewIfNeeded();
  await expect(oglLink).toBeInViewport();

  // At 390px mobile width, 3D showroom stacks above the conversation column with zero overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileChatBox = await chat.boundingBox();
  const mobileStageBox = await stage.boundingBox();
  expect(mobileStageBox!.y).toBeLessThan(mobileChatBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
