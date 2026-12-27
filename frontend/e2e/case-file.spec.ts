import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const MOCK_CLEAN_CASE = {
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
    vehicleSource: "live-production",
    motSource: "live",
  },
};

const MOCK_CLOCKED_CASE = {
  ...MOCK_CLEAN_CASE,
  vehicle: {
    ...MOCK_CLEAN_CASE.vehicle,
    registrationNumber: "MK15CLI",
    make: "VAUXHALL",
    model: "INSIGNIA",
    yearOfManufacture: 2015,
    fuelType: "DIESEL",
    euroStatus: "EURO 5",
    bodyArchetype: "saloon",
    motStatus: "Not valid",
    motExpiryDate: "2025-04-30",
  },
  motHistory: [
    {
      testNumber: "2001",
      completedDate: "2024-05-01",
      result: "PASSED",
      odometerMiles: 98500,
      defects: [],
      expiryDate: "2025-04-30",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-05-01T09:00:00Z",
    },
    {
      testNumber: "2002",
      completedDate: "2025-05-01",
      result: "FAILED",
      odometerMiles: 75000,
      defects: [
        {
          text: "Offside outer sill excessively corroded within prescribed area",
          severity: "MAJOR",
          zone: "chassis_underbody",
        },
      ],
      expiryDate: null,
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-05-01T14:00:00Z",
    },
  ],
  verification: {
    ulezStatus: "NotCompliant",
    ulezCompliant: false,
    ulezReason: "EURO 5 diesel does not meet UK ULEZ standard (Euro 6 required).",
    clockingDetected: true,
    clockingFlags: ["Odometer dropped by 23,500 miles between 2024-05-01 and 2025-05-01."],
    averageAnnualMiles: 0,
  },
};

test.beforeEach(({ page }) => page.clock.setFixedTime("2026-12-24T12:00:00Z"));

test("Page 2 Case File renders cleanly in Dark and Light with zero overflow, 44px targets, and 0 axe violations", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_CLEAN_CASE),
    });
  });

  await page.goto("/cases/YP17KRI");
  await expect(page.getByRole("heading", { name: "2017 Ford Fiesta" })).toBeVisible();
  await expect(page.getByTestId("stage-visual-hero-cutout")).toHaveAttribute(
    "data-model-key",
    "ford-fiesta",
  );
  await expect(page.getByTestId("vehicle-illustration-caption")).toContainText(/illustration/i);

  await page.getByText("See all 2 readings").click();
  await expect(page.getByText("9,150 more than the reading before")).toBeVisible();

  // Check zero horizontal overflow at current viewport
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  // Check minimum 44px touch targets on buttons, links, and summaries
  const smallTargets = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll("button, a, summary"));
    return els
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          text: (el.textContent || "").trim().slice(0, 40),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      })
      .filter((r) => r.width > 0 && r.height > 0 && r.height < 44);
  });
  expect(smallTargets).toEqual([]);

  // Test archetype and camera angle toggles
  await page.getByText("Change the shape").click();
  await page.getByRole("button", { name: "SUV" }).click();
  await expect(page.getByRole("button", { name: "SUV" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Underneath" }).click();
  await expect(page.getByText("Shown as: SUV")).toBeVisible();

  // Current theme WCAG 2.2 AA check
  const initialAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(initialAxe.violations).toEqual([]);

  // Toggle theme and verify opposite theme WCAG 2.2 AA parity
  await page.getByRole("button", { name: /switch to (light|dark) theme/i }).click();
  const toggledAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(toggledAxe.violations).toEqual([]);
});

test("Page 2 Case File answers first with a walk-away warning for MK15 CLI with 0 axe violations", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_CLOCKED_CASE),
    });
  });

  await page.goto("/cases/MK15CLI");
  await expect(page.getByRole("heading", { name: "2015 Vauxhall Insignia" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Walk away unless the seller can explain the mileage" }),
  ).toBeInViewport();

  const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(axe.violations).toEqual([]);
});

// A machine with no graphics card draws 3D on its processor. On GitHub that takes these tests up to
// 26 seconds, so the ones that draw the car get longer limits. What they check is the same.
const expect3d = expect.configure({ timeout: 20_000 });

test("the 3D car opens on request, follows the MOT items and falls back to the picture", async ({
  page,
}) => {
  test.slow();
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: MOCK_CLEAN_CASE }));
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("/cases/YP17KRI");

  const picture = page.getByTestId("stage-visual-hero-cutout");
  await expect3d(picture).toBeVisible();
  await expect3d(page.locator("canvas")).toHaveCount(0);

  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect3d(page.locator("canvas")).toBeVisible();
  await expect3d(picture).toHaveCount(0);
  await expect3d(page.getByText("in the colour DVLA records")).toBeVisible();
  // The licence of the hatchback file asks for this credit.
  const author = page.getByRole("link", { name: "vinish.dev" });
  await expect(author).toHaveAttribute("href", /^https:\/\/vinish\.dev\//);
  await expect(page.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );

  const pin = page.getByRole("button", { name: /MOT item 1, advisory: Nearside front brake disc/ });
  await expect3d(pin).toBeVisible();
  await expect(pin).toHaveClass(/bg-status-warning/);
  const before = await pin.boundingBox();
  await page.getByRole("button", { name: "Turn right" }).click();
  await expect3d.poll(async () => (await pin.boundingBox())?.x).not.toBe(before?.x);

  // Swiping up or down on the car must still scroll the page.
  expect(await page.locator("canvas").evaluate((c) => getComputedStyle(c).touchAction)).toBe(
    "pan-y",
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);

  await page.getByRole("button", { name: "Show the picture" }).click();
  await expect3d(picture).toBeVisible();

  // The 3D car follows the body shape. Unit tests build all six.
  await page.getByRole("button", { name: "View in 3D" }).click();
  await page.getByText("Change the shape").click();
  await page.getByRole("button", { name: "Van", exact: true }).click();
  await expect3d(page.getByText("A general van in")).toBeVisible();
  await expect(author).toHaveCount(0);
  await expect3d(page.getByText("You chose this body shape")).toBeVisible();
  await expect3d(pin).toBeVisible();
  expect(failures).toEqual([]);
});

test("a device that cannot draw 3D keeps the picture and says why", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: MOCK_CLEAN_CASE }));
  await page.goto("/cases/YP17KRI");
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect(page.getByText("The 3D view could not open")).toBeVisible();
  await expect(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect(page.getByRole("button", { name: /Inspect MOT defect 1/ })).toBeVisible();
});

test("a 3D car that does not download shows the picture, and can be tried again", async ({
  page,
}) => {
  test.slow();
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: MOCK_CLEAN_CASE }));
  await page.route("**/hatchback.*.glb", (route) => route.abort());
  await page.goto("/cases/YP17KRI");
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect3d(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect3d(page.getByText("The 3D car could not load")).toBeVisible();

  // Only the hatchback file is unavailable.
  await page.getByText("Change the shape").click();
  await page.getByRole("button", { name: "Van", exact: true }).click();
  await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await page.getByRole("button", { name: "Hatchback", exact: true }).click();
  await page.unroute("**/hatchback.*.glb");
  await page.getByRole("button", { name: "Try 3D again" }).click();
  await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await expect3d(page.getByText("Loading the 3D car")).toHaveCount(0);
});

test("tapping a 3D pin shows that item, and an offside item is on the offside", async ({
  page,
}) => {
  test.slow();
  const defects = [
    { text: "Nearside front brake disc worn", severity: "ADVISORY", zone: "front_left_brake" },
    { text: "Offside headlamp aim too low", severity: "MAJOR", zone: "front_lights" },
    { text: "Nearside front seat belt frayed", severity: "MAJOR", zone: "general" },
    { text: "Front brake pads wearing thin", severity: "ADVISORY", zone: "front_brakes" },
    { text: "Offside rear tyre worn", severity: "ADVISORY", zone: "rear_right_tyre" },
  ];
  const [test1] = MOCK_CLEAN_CASE.motHistory;
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: { ...MOCK_CLEAN_CASE, motHistory: [{ ...test1, defects }] } }),
  );
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) scripts.push(response.url());
  });
  await page.goto("/cases/YP17KRI");
  await expect3d(page.getByRole("button", { name: "View in 3D" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const before = scripts.length;
  await page.getByRole("button", { name: "View in 3D" }).click();

  const pins = page.getByRole("button", { name: /^MOT item/ });
  await expect3d(pins).toHaveCount(5);
  expect(scripts.length).toBeGreaterThan(before);
  const tyre = page.getByRole("button", { name: /MOT item 5, \w+: Offside rear tyre/ });
  await expect3d(tyre).toHaveAttribute("data-hidden", "true");
  await expect3d(page.getByText("does not give the side for item 4")).toBeVisible();
  // An item with no one place keeps its number, and is listed instead of pinned to a door.
  await expect3d(
    page.getByRole("group", { name: "Not placed on the car" }).getByRole("button"),
  ).toHaveText("3");

  await tyre.click();
  await expect3d(tyre).toHaveAttribute("data-hidden", "false");
  await expect3d(page.getByRole("button", { name: /^5\. Offside rear tyre worn/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  // Turned away, then tapped again: the car turns back to the same item.
  for (let turn = 0; turn < 4; turn += 1) {
    await page.getByRole("button", { name: "Turn right" }).click();
  }
  await expect3d(tyre).toHaveAttribute("data-hidden", "true");
  await tyre.focus();
  await page.keyboard.press("Enter");
  await expect3d(tyre).toHaveAttribute("data-hidden", "false");

  // If the phone takes the drawing context away, the picture comes back.
  await page.locator("canvas").evaluate((canvas) => {
    (canvas as HTMLCanvasElement)
      .getContext("webgl2")
      ?.getExtension("WEBGL_lose_context")
      ?.loseContext();
  });
  await expect3d(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect3d(page.getByText("The 3D view stopped working")).toBeVisible();
  await page.getByRole("button", { name: "Try 3D again" }).click();
  await expect3d(page.locator("canvas")).toBeVisible();
});

for (const [width, height] of [
  [360, 740],
  [768, 1024],
  [820, 1180],
  [844, 390],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`the answer comes first and nothing scrolls sideways at ${width} x ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify(MOCK_CLOCKED_CASE) }),
    );
    await page.goto("/cases/MK15CLI");

    const answer = page.getByRole("heading", { name: /^Walk away unless/ });
    await expect(answer).toBeInViewport({ ratio: 1 });
    const car = page.getByRole("region", { name: "The car", exact: true });
    const cards = page.getByRole("region", { name: "1 thing on the last MOT" });
    const [answerBox, carBox, cardsBox] = [
      (await answer.boundingBox())!,
      (await car.boundingBox())!,
      (await cards.boundingBox())!,
    ];
    expect(answerBox.y).toBeLessThan(carBox.y);
    // The car is beside the cards when there is room, and above them when there is not.
    if (width >= 900) {
      expect(carBox.x).toBeGreaterThan(cardsBox.x + cardsBox.width);
    } else {
      expect(cardsBox.y).toBeGreaterThanOrEqual(carBox.y + carBox.height);
      await cards.getByRole("link", { name: "See it on the car" }).click();
      await expect(page.getByRole("button", { name: /Inspect MOT defect 1/ })).toBeInViewport();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  });
}

test("the car stays in view beside a long list of faults", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const [, latest] = MOCK_CLEAN_CASE.motHistory;
  const defects = Array.from({ length: 10 }, (_, index) => ({
    text: `Front brake disc worn, item ${index + 1}`,
    severity: "ADVISORY",
    zone: "front_brakes",
  }));
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: { ...MOCK_CLEAN_CASE, motHistory: [{ ...latest, defects }] } }),
  );
  await page.goto("/cases/YP17KRI");
  await page.getByRole("button", { name: /^10\. Front brake disc/ }).click();
  await page
    .getByRole("button", { name: /^10\. Front brake disc/ })
    .evaluate((card) => card.scrollIntoView({ block: "end" }));
  await expect(page.getByTestId("stage-visual-hero-cutout")).toBeInViewport({ ratio: 1 });
});

test("a retest on the same day, notes from the tester and an estimated ULEZ status fit on the page", async ({
  page,
}) => {
  const [first, latest] = MOCK_CLEAN_CASE.motHistory;
  const body = {
    ...MOCK_CLEAN_CASE,
    motHistory: [
      first,
      {
        ...latest,
        testNumber: "1002a",
        result: "FAILED",
        expiryDate: null,
        completedAtUtc: "2026-03-14T08:30:00Z",
        defects: [
          {
            text: "Offside Rear Stop lamp(s) not working (4.3.1 (a) (ii))",
            severity: "MAJOR",
            zone: "rear_lights",
          },
        ],
      },
      {
        ...latest,
        defects: [
          ...latest!.defects,
          {
            text: "Nearside Rear Child Seat fitted not allowing full inspection of adult belt",
            severity: "ADVISORY",
            zone: "general",
            note: "PartNotSeen",
          },
          {
            text: "Items removed from driver's view prior to test",
            severity: "ADVISORY",
            zone: "general",
            note: "Information",
          },
        ],
      },
    ],
    verification: {
      ...MOCK_CLEAN_CASE.verification,
      ulezStatus: "ProbablyCompliant",
      ulezCompliant: false,
      ulezReason: "Probably meets the ULEZ standard, based on its age. Check with TfL.",
    },
  };
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) }),
  );
  await page.goto("/cases/YP17KRI");
  await expect(page.getByText("then passed a retest that day.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 thing on the last MOT" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Notes from the tester" })).toBeVisible();
  await expect(
    page.getByText("Offside Rear Stop lamp(s) not working", { exact: true }),
  ).toBeVisible();
  const link = await page
    .getByRole("link", { name: "Check this car on TfL's website" })
    .boundingBox();
  expect(link!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a question on the car page goes on in the chat, with the same car", async ({ page }) => {
  const asked: unknown[] = [];
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: MOCK_CLEAN_CASE }));
  await page.route("**/api/v1/assistant/*", (route) => {
    asked.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        runId: "1",
        handoff: { toAgentId: "mot-history-analyst", reasonCode: "topic-chosen" },
        status: "Completed",
        summary: "No mileage drop found.",
        toolReceipts: [],
        citations: [],
        events: [],
        draftLetter: null,
      },
    });
  });
  await page.goto("/cases/YP17KRI");
  await page.getByLabel("Your question about this car").fill("Has the mileage gone down?");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("article", { name: "Answer" })).toContainText(
    "No mileage drop found.",
  );
  await expect(page.getByRole("button", { name: "Change car" })).toBeVisible();
  expect(asked).toEqual([{ message: "Has the mileage gone down?", registrationNumber: "YP17KRI" }]);

  // The same car again, now for a garage quote. The conversation goes on.
  await page.goBack();
  await page.getByRole("button", { name: "Check a garage quote" }).press("Enter");
  await expect(page.getByRole("article", { name: "Garage quote", exact: true })).toBeVisible();
  await expect(page.getByTestId("chat-turn")).toHaveCount(3);
  await expect(page.getByTestId("chat-turn").last()).toBeFocused();
});

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`the four checks and the chosen part's name fit under and on the car at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({ json: MOCK_CLEAN_CASE }),
    );
    await page.goto("/cases/YP17KRI");
    const car = (await page.getByRole("region", { name: "The car", exact: true }).boundingBox())!;
    const checks = (await page.getByRole("region", { name: "The other checks" }).boundingBox())!;
    expect(checks.y).toBeGreaterThanOrEqual(car.y + car.height);
    expect(Math.abs(checks.x - car.x)).toBeLessThan(1);
    expect(Math.abs(checks.width - car.width)).toBeLessThan(1);

    const name = page.getByTestId("chosen-part");
    await expect(name).toHaveText("Front brake");
    const [box, pin] = [
      (await name.boundingBox())!,
      (await page.getByRole("button", { name: /Inspect MOT defect 1/ }).boundingBox())!,
    ];
    expect(box.x).toBeGreaterThan(car.x);
    expect(box.x + box.width).toBeLessThan(car.x + car.width);
    // The name is next to its pin, not over it.
    const isApart =
      box.x >= pin.x + pin.width ||
      box.x + box.width <= pin.x ||
      box.y >= pin.y + pin.height ||
      box.y + box.height <= pin.y;
    expect(isApart).toBe(true);
  });
}

test("the next MOT list opens with a keyboard, and passes axe when open", async ({ page }) => {
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: MOCK_CLEAN_CASE }));
  await page.goto("/cases/YP17KRI");
  const box = page.locator("details", { hasText: "Before the next MOT" });
  await box.locator("summary").focus();
  await page.keyboard.press("Enter");
  const link = box.getByRole("link", { name: "What an MOT checks, on GOV.UK" });
  await expect(link).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});

for (const [shape, title] of [
  ["Estate", "Sport Sedan"],
  ["Van", "White Delivery Van"],
  ["Saloon", "Sport Sedan"],
  ["SUV", "Luxury SUV"],
  ["Coupe", "Grand Tourer"],
] as const) {
  test(`the ${shape} loads only its own 3D file and retries a failed download`, async ({
    page,
  }) => {
    test.slow();
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({ json: MOCK_CLEAN_CASE }),
    );
    const files: string[] = [];
    await page.route("**/*.glb", (route) => {
      files.push(route.request().url());
      return files.length === 1 ? route.abort() : route.continue();
    });
    await page.goto("/cases/YP17KRI");
    await page.getByText("Change the shape").click();
    await page.getByRole("button", { name: shape, exact: true }).click();
    await expect(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
    expect(files).toEqual([]);
    await page.getByRole("button", { name: "View in 3D" }).click();
    await expect3d(page.getByText("The 3D car could not load")).toBeVisible();
    await expect(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
    await page.getByRole("button", { name: "Try 3D again" }).click();
    await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
    await expect(page.getByText(title, { exact: false })).toBeVisible();
    if (shape === "Van") {
      await expect(page.getByRole("link", { name: "Tevy" })).toHaveAttribute(
        "href",
        "https://tevy.dev/models/delivery-van",
      );
      await expect(page.getByRole("link", { name: "vinish.dev" })).toHaveCount(0);
    } else
      await expect(page.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
        "href",
        "https://creativecommons.org/licenses/by/4.0/",
      );
    if (shape === "SUV" || shape === "Van") {
      await expect(page.getByRole("link", { name: "Mint" })).toHaveAttribute(
        "href",
        shape === "Van"
          ? "https://mint.gg/free-3d-models/white-delivery-van"
          : "https://mint.gg/free-3d-models/compact-suv",
      );
      await expect(page.getByRole("link", { name: "CC0" })).toHaveAttribute(
        "href",
        "https://creativecommons.org/publicdomain/zero/1.0/",
      );
    }
    const credits = shape === "Van" ? ["Mint", "Tevy", "CC0"] : ["vinish.dev", "CC BY 4.0"];
    if (shape === "SUV") credits.push("Mint", "CC0");
    for (const name of credits) {
      const rect = await page.getByRole("link", { name }).boundingBox();
      expect(rect?.width).toBeGreaterThanOrEqual(44);
      expect(rect?.height).toBeGreaterThanOrEqual(44);
    }
    expect(files).toEqual([expect.stringContaining("/" + shape.toLowerCase() + "."), files[0]]);
  });
}
