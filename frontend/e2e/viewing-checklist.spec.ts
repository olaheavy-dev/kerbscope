import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, SKY } from "./drawings";

// The road over the viewing checklist (#515). No backend runs here, so the car is prepared.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
/** Each fault that no list of names has is a check of its own, so this makes a very long checklist. */
const audit = (faults: number) => ({
  vehicle: {
    registrationNumber: "YP17KRI",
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
      defects: Array.from({ length: faults }, (_, index) => ({
        text: `Something that has no short name, number ${index + 1}`,
        severity: "ADVISORY",
        zone: "unknown",
      })),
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

async function open(page: Page, faults: number) {
  await page.clock.setFixedTime("2026-12-30T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: audit(faults) }));
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: /^View details/ }).click();
  const list = page.getByRole("dialog").getByRole("region", { name: "Viewing checklist" });
  await list.getByText(/^Other checks for any car/).click();
  return list;
}

/** The marks in order from left to right, all inside the road, and none on top of another. The car is inside too. */
async function expectRoad(list: Locator, at: string) {
  const road = list.locator("[data-road]");
  const frame = (await road.boundingBox())!;
  const marks = await road.locator("[data-check]").evaluateAll((all) =>
    all.map((mark) => {
      const { left, right, top } = mark.getBoundingClientRect();
      return { left, right, top };
    }),
  );
  expect(marks.length, at).toBe(await list.getByRole("checkbox").count());
  let end = frame.x;
  for (const { left, right, top } of marks) {
    expect(left, at).toBeGreaterThanOrEqual(end);
    expect(top, at).toBeGreaterThanOrEqual(frame.y);
    end = right;
  }
  expect(end, at).toBeLessThanOrEqual(frame.x + frame.width);
}
const carOf = async (list: Locator) =>
  await list.locator("[data-car]").evaluate((car) => {
    const { left, right } = car.querySelector("g")!.getBoundingClientRect();
    return { left, right };
  });

test("the car drives on with each check, and the posts fill from the left", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const list = await open(page, 1);
  const boxes = list.getByRole("checkbox");
  const total = await boxes.count();
  const road = list.locator("[data-road]");
  const frame = (await road.boundingBox())!;
  let before = (await carOf(list)).left;
  expect(before).toBeGreaterThanOrEqual(frame.x);

  // From the last one, so the place of a check in the list does not matter.
  for (let done = 1; done <= total; done++) {
    await boxes.nth(total - done).check();
    await expect(list.getByRole("status")).toHaveText(`${done} of ${total} done.`);
    await expect(road.locator("[data-check=done]")).toHaveCount(done);
    const { left, right } = await carOf(list);
    // At once, because this person asked for less motion.
    expect(left).toBeGreaterThan(before);
    expect(right).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
    before = left;
    if (done === 2) {
      await page.mouse.move(0, 0);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations).toEqual([]);
      await expect(road.locator("..")).toHaveScreenshot("two-done.png", {
        maxDiffPixelRatio: 0.01,
      });
    }
  }
  await expect(road.locator("..")).toHaveScreenshot("all-done.png", { maxDiffPixelRatio: 0.01 });
});

for (const { faults, name } of [
  { faults: 1, name: "a usual list" },
  { faults: 40, name: "a very long list" },
])
  test(`${name} fits from 320 px, with large text too`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const list = await open(page, faults);
    await list.getByRole("checkbox").first().check();
    await atEachSize(page, async (at) => {
      const road = list.locator("[data-road]");
      if (at === "320 px at 100%" || faults === 40)
        await expect(road, at).toHaveAttribute("data-road", "marks");
      if (at === "390 px at 200%") await expect(road, at).toHaveAttribute("data-road", "marks");
      if (at === "1440 px at 100%" && faults === 1)
        await expect(road, at).toHaveAttribute("data-road", "posts");
      await expectRoad(list, at);
      await expectNoSidewaysScroll(page, at);
      const row = (await list.locator("label").first().boundingBox())!;
      expect(row.height, at).toBeGreaterThanOrEqual(44);
    });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    if (faults === 40) {
      await expect(list.locator("[data-road]").locator("..")).toHaveScreenshot("long-list.png", {
        maxDiffPixelRatio: 0.01,
      });
      return;
    }
    // Usual text on a usual phone has its posts.
    await expect(list.locator("[data-road]")).toHaveAttribute("data-road", "posts");
    await page.emulateMedia({ forcedColors: "active" });
    await expect(list.getByRole("status")).toBeVisible();
    // The posts and the car have our colours, so they need our sky behind them and not the person's background.
    await expect(list.locator("[data-road]")).toHaveCSS("background-color", SKY);
    await expect(list.locator("[data-road]").locator("..")).toHaveScreenshot("forced-colours.png", {
      maxDiffPixelRatio: 0.01,
    });
  });

test("the car moves smoothly for a person who did not ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const list = await open(page, 1);
  const car = list.locator("[data-car]");
  await expect(car).toHaveCSS("transition-duration", "0.7s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(car).toHaveCSS("transition-property", "none");
});

test("the car stands still while the window opens on a narrow phone, and moves with a check", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addInitScript(() => {
    Object.assign(window, { carMoves: 0 });
    document.addEventListener("transitionrun", ({ target }) => {
      if ((target as Element).matches("[data-car]"))
        (window as unknown as { carMoves: number }).carMoves++;
    });
  });
  const moves = () => page.evaluate(() => (window as unknown as { carMoves: number }).carMoves);
  const list = await open(page, 1);
  await expect(list.locator("[data-road]")).toHaveAttribute("data-road", "marks");
  await expect(list.locator("[data-car]")).toHaveCSS("transition-duration", "0.7s");
  expect(await moves()).toBe(0);
  await list.getByRole("checkbox").first().check();
  await expect.poll(moves).toBe(1);
});
