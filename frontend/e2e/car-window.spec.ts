import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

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
    ulezReason:
      "Euro 6 petrol and petrol hybrid cars meet London's ULEZ standard, which needs Euro 4 or newer.",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "live-production",
    motSource: "live",
  },
};

/** No record names its shape, so the person can choose one. */
const MOCK_UNKNOWN_SHAPE = {
  ...MOCK_CLEAN_CASE,
  vehicle: { ...MOCK_CLEAN_CASE.vehicle, model: "KERB SPECIAL", bodyArchetype: "unknown" },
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
    ulezReason: "Euro 5 diesel cars do not meet London's ULEZ standard, which needs Euro 6.",
    clockingDetected: true,
    clockingFlags: ["The mileage went down from 98,500 on 2024-05-01 to 75,000 on 2025-05-01."],
    averageAnnualMiles: 0,
  },
};

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

/** Checks the car in the chat, and gives back its result. */
async function check(page: Page, car: unknown = MOCK_CLEAN_CASE) {
  const { registrationNumber } = (car as typeof MOCK_CLEAN_CASE).vehicle;
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: car }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill(registrationNumber);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const result = page.getByRole("article", { name: `Result for ${registrationNumber}` });
  await expect(result).toBeVisible();
  return result;
}

/** Checks the car, then opens everything about it in the window over the chat. */
async function openWindow(page: Page, car: unknown = MOCK_CLEAN_CASE) {
  const result = await check(page, car);
  await result.getByRole("button", { name: /^View details/ }).click();
  const window = page.getByRole("dialog");
  await expect(window).toBeVisible();
  return window;
}

/** How far the window's content is wider than the window. */
const tooWide = (page: Page) =>
  page
    .getByRole("region", { name: "Details", exact: true })
    .evaluate((box) => box.scrollWidth - box.clientWidth);

test("the car window fits in light and dark, with 44px targets and no axe violations", async ({
  page,
}) => {
  const window = await openWindow(page);
  await expect(window.getByTestId("stage-visual-hero-cutout")).toHaveAttribute(
    "data-model-key",
    "ford-fiesta",
  );
  await expect(window.getByTestId("vehicle-illustration-caption")).toContainText(/illustration/i);

  // The line names both readings, so there is no list of them.
  await expect(window.getByText(/^See all/)).toHaveCount(0);

  expect(await tooWide(page)).toBeLessThanOrEqual(0);

  // Check minimum 44px touch targets on buttons, links, and summaries
  const smallTargets = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll("dialog button, dialog a, dialog summary"));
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

  // The records name this model, so there is no shape to choose.
  await expect(page.getByText("Wrong body shape? Change it")).toHaveCount(0);

  // WCAG 2.2 AA in the theme of this run, then in the other one.
  const initialAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(initialAxe.violations).toEqual([]);
  const isDark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  await page.emulateMedia({ colorScheme: isDark ? "light" : "dark", reducedMotion: "reduce" });
  const toggledAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(toggledAxe.violations).toEqual([]);
});

test("a person can choose the shape of a car that no record names", async ({ page }) => {
  await openWindow(page, MOCK_UNKNOWN_SHAPE);
  await page.getByText("Wrong body shape? Change it").click();
  const suv = page.getByRole("button", { name: "SUV", exact: true });
  await suv.click();
  await expect(suv).toHaveAttribute("aria-pressed", "true");
  expect((await suv.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
});

test("the summary copies from the window, and says so", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void (document.body.dataset.copied = text) },
    });
  });
  const window = await openWindow(page);
  const copy = window.getByRole("button", { name: "Copy summary" });
  expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await copy.click();
  await expect(window.getByRole("button", { name: "Summary copied" })).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-copied", /Kerbscope car check: YP17KRI/);
});

test("the window of a car with a mileage drop has no axe violations", async ({ page }) => {
  const result = await check(page, MOCK_CLOCKED_CASE);
  await expect(
    result.getByRole("heading", { name: "Walk away unless the seller can explain the mileage" }),
  ).toBeVisible();
  await result.getByRole("button", { name: /^View details/ }).click();
  await expect(page.getByRole("dialog")).toContainText("The mileage went down.");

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
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await openWindow(page);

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

  // In the window, a swipe on the car turns it, as in the chat.
  expect(await page.locator("canvas").evaluate((c) => getComputedStyle(c).touchAction)).toBe(
    "none",
  );
  expect(await tooWide(page)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);

  await page.getByRole("button", { name: "Show the picture" }).click();
  await expect3d(picture).toBeVisible();

  expect(failures).toEqual([]);
});

test("the 3D car follows the body shape that a person chose", async ({ page }) => {
  // Unit tests build all six.
  test.slow();
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await openWindow(page, MOCK_UNKNOWN_SHAPE);
  await page.getByRole("button", { name: "View in 3D" }).click();
  const pin = page.getByRole("button", { name: /MOT item 1, advisory: Nearside front brake disc/ });
  await page.getByText("Wrong body shape? Change it").click();
  await page.getByRole("button", { name: "Van", exact: true }).click();
  await expect3d(page.getByText("A general van in")).toBeVisible();
  await expect(page.getByRole("link", { name: "vinish.dev" })).toHaveCount(0);
  await expect3d(page.getByText("You chose this body shape")).toBeVisible();
  await expect3d(pin).toBeVisible();
  expect(failures).toEqual([]);
});

test("a device that cannot draw 3D keeps the picture and says why", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await openWindow(page);
  const toggle = page.getByRole("button", { name: "View in 3D" });
  await toggle.focus();
  await toggle.press("Enter");
  await expect(page.getByText("The 3D view could not open")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show the picture" })).toHaveCount(0);
  await expect(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect(page.getByRole("button", { name: /Inspect MOT defect 1/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "The car", exact: true })).toBeFocused();
});

test("a 3D car that does not download shows the picture, and can be tried again", async ({
  page,
}) => {
  test.slow();
  await page.route("**/hatchback.*.glb", (route) => route.abort());
  await openWindow(page, MOCK_UNKNOWN_SHAPE);
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect3d(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect3d(page.getByText("The 3D car could not load")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show the picture" })).toHaveCount(0);

  // Only the hatchback file is unavailable.
  await page.getByText("Wrong body shape? Change it").click();
  await page.getByRole("button", { name: "Van", exact: true }).click();
  await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await page.getByRole("button", { name: "Hatchback", exact: true }).click();
  await page.unroute("**/hatchback.*.glb");
  await page.getByRole("button", { name: "Try 3D again" }).click();
  await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await expect3d(page.getByText("Loading the 3D car")).toHaveCount(0);
});

test("3D code that does not download shows the picture, and trying again loads it", async ({
  page,
}) => {
  test.slow();
  await openWindow(page);
  // The page has its own scripts by now, so these are the scripts of the 3D car.
  const refused: string[] = [];
  await page.route("**/_next/static/chunks/**", (route) => {
    refused.push(route.request().url());
    return route.abort();
  });
  const toggle = page.getByRole("button", { name: "View in 3D" });
  await toggle.focus();
  await toggle.press("Enter");
  const again = page.getByRole("button", { name: "Try 3D again" });
  await expect3d(again).toBeVisible();
  await expect(page.getByText("The 3D view could not open")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show the picture" })).toHaveCount(0);
  await expect(page.getByTestId("stage-visual-hero-cutout")).toBeVisible();
  await expect(page.getByRole("region", { name: "The car", exact: true })).toBeFocused();
  expect(refused.length).toBeGreaterThan(0);

  await page.unroute("**/_next/static/chunks/**");
  await again.click();
  await expect3d(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await expect(again).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show the picture" })).toBeVisible();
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
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) scripts.push(response.url());
  });
  await openWindow(page, { ...MOCK_CLEAN_CASE, motHistory: [{ ...test1, defects }] });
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
  ).toHaveText("2");

  await tyre.click();
  await expect3d(tyre).toHaveAttribute("data-hidden", "false");
  await expect3d(
    page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: /^5\./ }) }),
  ).toHaveClass(/border-accent-primary/);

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
  test(`the car and its items fit at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const window = await openWindow(page, MOCK_CLOCKED_CASE);

    const car = window.getByRole("region", { name: "The car", exact: true });
    const items = window.getByRole("region", { name: /^On the last MOT/ });
    const [carBox, itemsBox] = [(await car.boundingBox())!, (await items.boundingBox())!];
    // The car is beside the items when there is room, and above them when there is not.
    if (width >= 900) {
      expect(itemsBox.x).toBeGreaterThan(carBox.x + carBox.width);
    } else {
      expect(itemsBox.y).toBeGreaterThanOrEqual(carBox.y + carBox.height);
    }
    const show = items.getByRole("button", { name: /^See it on the car/ });
    // Beside the list, the car is already there, so no button goes to it.
    if (width >= 900) await expect(show).toBeHidden();
    else {
      await show.click();
      await expect(car).toBeFocused();
    }
    await expect(window.getByRole("button", { name: /Inspect MOT defect 1/ })).toBeInViewport();
    expect(await tooWide(page)).toBeLessThanOrEqual(0);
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
  const window = await openWindow(page, {
    ...MOCK_CLEAN_CASE,
    motHistory: [{ ...latest, defects }],
  });
  await window
    .getByRole("list", { name: "MOT items in full" })
    .locator(":scope > li")
    .last()
    .evaluate((card) => card.scrollIntoView({ block: "end" }));
  await expect(window.getByTestId("stage-visual-hero-cutout")).toBeInViewport({ ratio: 1 });
});

test("a retest on the same day, notes from the tester and an estimated ULEZ status fit in the window", async ({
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
  const window = await openWindow(page, body);
  await expect(page.getByText("then passed a retest that day.").first()).toBeAttached();
  await expect(
    window.getByRole("list", { name: "MOT items in full" }).locator(":scope > li"),
  ).toHaveCount(1);
  await expect(window.getByRole("heading", { name: "Notes from the tester" })).toBeVisible();
  await expect(
    window.getByText("The tester wrote: Offside Rear Stop lamp(s) not working", { exact: true }),
  ).toBeVisible();
  const link = await window
    .getByRole("link", { name: "Check this car on TfL's website" })
    .boundingBox();
  expect(link!.height).toBeGreaterThanOrEqual(44);
  expect(await tooWide(page)).toBeLessThanOrEqual(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

for (const width of [360, 390, 768, 1024, 1440]) {
  test(`the chosen part's name fits on the car at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const window = await openWindow(page);
    // From 900 px the car is beside the list, and its pin chooses the part.
    if (width >= 900) await window.getByRole("button", { name: /Inspect MOT defect 1/ }).click();
    else await window.getByRole("button", { name: /^See it on the car/ }).click();
    const car = (await window.getByRole("region", { name: "The car", exact: true }).boundingBox())!;

    const name = window.getByTestId("chosen-part");
    await expect(name).toHaveText("Front brake");
    const [box, pin] = [
      (await name.boundingBox())!,
      (await window.getByRole("button", { name: /Inspect MOT defect 1/ }).boundingBox())!,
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
  await openWindow(page);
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
    const files: string[] = [];
    await page.route("**/*.glb", (route) => {
      files.push(route.request().url());
      return files.length === 1 ? route.abort() : route.continue();
    });
    await openWindow(page, MOCK_UNKNOWN_SHAPE);
    await page.getByText("Wrong body shape? Change it").click();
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

/** Types one line of a quote with the car's plate, and checks it against the car's last MOT. */
async function openFromQuote(page: Page) {
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: MOCK_CLOCKED_CASE }),
  );
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({
      json: {
        subtotalExVatGbp: 321,
        vatAmountGbp: 64.2,
        totalGbp: 385.2,
        vatDifferenceGbp: null,
        totalDifferenceGbp: 0,
        result: "Matches",
      },
    }),
  );
  await page.goto("/#quote");
  await page.getByRole("button", { name: "Type in the quote" }).click();
  const quote = page.getByRole("dialog");
  await quote.getByLabel("Number plate (optional)").fill("MK15CLI");
  await quote.getByLabel("What is it for? (optional)").fill("Sill repair");
  await quote.getByLabel("Price, in pounds").fill("321");
  await quote.getByRole("button", { name: "Check the quote" }).click();
  const open = quote.getByRole("button", { name: "See the MOT items on the car" });
  await open.click();
  const car = page.getByRole("dialog", { name: /MK15CLI/ });
  await expect(car).toBeVisible();
  return { car, open };
}

/** The picture of the car has arrived, so a screenshot of the window is whole. */
const pictureLoaded = (window: Locator) =>
  expect
    .poll(() =>
      window
        .getByRole("region", { name: "The car", exact: true })
        .locator("img")
        .evaluateAll((all) => all.every((image) => (image as HTMLImageElement).complete)),
    )
    .toBe(true);

test("a hatchback with no MOT items has a plain picture in the chat and window", async ({
  page,
}) => {
  const result = await check(page, {
    ...MOCK_CLEAN_CASE,
    vehicle: { ...MOCK_CLEAN_CASE.vehicle, make: "KIA", model: "PICANTO" },
    motHistory: [],
  });
  const preview = result.locator("figure img");
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("src", /hatchback/);
  await result.getByRole("button", { name: /^View details/ }).click();
  const car = page.getByRole("dialog").getByRole("region", { name: "The car", exact: true });
  const picture = car.getByTestId("stage-visual-hero-cutout");
  await expect(picture).toHaveAttribute("data-model-key", "generic");
  await picture.evaluate((image: HTMLImageElement) => image.decode());
  await expect(car.locator("button[data-hidden]")).toHaveCount(0);
  await expect(picture).toHaveScreenshot("plain-hatchback.png");
});

test("the window of a car looks as approved", async ({ page }) => {
  const window = await openWindow(page);
  await pictureLoaded(window);
  await expect(page).toHaveScreenshot("car-window.png");
});

// The car itself is drawn by the graphics card, which differs by machine, so it is covered. Its paint and its
// markers have unit tests (car3d.test.ts, ModelCar.test.tsx).
test("what stands around the 3D car looks as approved", async ({ page }) => {
  test.slow();
  // Tall enough for all of it: a short screen cuts it, or puts the Ask bar over it.
  await page.setViewportSize({ ...page.viewportSize()!, height: 1400 });
  const window = await openWindow(page);
  await window.getByRole("button", { name: "View in 3D" }).click();
  await expect3d(window.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible();
  await expect(window.getByRole("region", { name: "The car", exact: true })).toHaveScreenshot(
    "car-window-3d.png",
    { mask: [window.locator("canvas")] },
  );
});

test("a car opened from a quote starts with the answer, and looks as approved", async ({
  page,
}) => {
  const { car } = await openFromQuote(page);
  const answer = car.getByRole("heading", {
    name: "Walk away unless the seller can explain the mileage",
  });
  await expect(answer).toBeInViewport();
  await pictureLoaded(car);
  expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);
  await expect(page).toHaveScreenshot("car-window-from-quote.png");
});

// A real browser gives the focus back and locks the page's scroll, which the unit tests cannot show.
test("after Back and Forward, the quote and its car window still close and open", async ({
  page,
}) => {
  const { car, open } = await openFromQuote(page);
  const overflow = () => page.evaluate(() => getComputedStyle(document.documentElement).overflow);
  await page.goBack();
  await expect(car).toBeHidden();
  await expect(open).toBeFocused();
  await page.goForward();
  const quote = page.getByRole("dialog");
  await expect.poll(() => page.evaluate(() => history.state.kerbscopeWindow > 0)).toBe(true);
  await quote.getByRole("button", { name: "Close" }).click();
  await expect(quote).toBeHidden();
  // The card has its result now, and the focus is back on its main button.
  const card = page.getByRole("article", { name: "Garage quote" });
  const view = card.getByRole("button", { name: "View details" });
  await expect(view).toBeFocused();
  expect(await overflow()).not.toBe("hidden");
  await view.click();
  await expect(quote).toBeVisible();
  expect(await overflow()).toBe("hidden");
});

// A reload keeps the history's step, so the page leaves it: one press of Back must never do nothing.
test("a reload with the window open leaves no step behind", async ({ page }) => {
  await page.goto("/privacy");
  const window = await openWindow(page);
  await expect(window).toBeVisible();
  await page.reload();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect.poll(() => page.evaluate(() => history.state?.kerbscopeWindow ?? 0)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/privacy$/);
});
