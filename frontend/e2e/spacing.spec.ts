import { expect, test, type Page } from "@playwright/test";

const AUDIT = {
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA ZETEC",
    yearOfManufacture: 2017,
    colour: "SILVER",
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
  motHistory: [
    {
      testNumber: "MOT-1",
      completedDate: "2025-03-11",
      result: "PASSED",
      odometerMiles: 45_080,
      defects: [],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: null,
    },
    {
      testNumber: "MOT-2",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 54_120,
      defects: [
        {
          text: "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
      ],
      expiryDate: "2027-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: null,
    },
  ],
  motHistoryRead: true,
  recall: "Unknown",
  modelRecalls: {
    status: "Ready",
    model: "FIESTA",
    readOn: "2026-12-26",
    items: [
      {
        number: "R/2025/094",
        launchedOn: "2024-12-19",
        listedFor: ["FIESTA"],
        defect: "Affected vehicles may develop a crack in the hose.",
        remedy: "Inspect and replace if needed.",
        vehicleCount: 1200,
        saysDoNotDrive: false,
        hasBuildDates: true,
      },
      {
        number: "R/2020/183",
        launchedOn: "2020-06-26",
        listedFor: ["FIESTA"],
        defect: "The cooling pump fuse may overheat.",
        remedy: "Replace the 15 Amp fuse with a 7.5 Amp fuse.",
        vehicleCount: 91814,
        saysDoNotDrive: false,
        hasBuildDates: true,
      },
    ],
  },
  similarCars: {
    status: "Ready",
    model: "FIESTA",
    age: 9,
    year: 2025,
    tests: 116_198,
    failed: 39_500,
    allTests: 2_148_586,
    allFailed: 580_000,
    milesLow: 44_000,
    milesHigh: 80_000,
    parts: [
      { part: "lights", failed: 18_591 },
      { part: "suspension", failed: 12_781 },
      { part: "tyres", failed: 11_619 },
    ],
    byAge: [
      { age: 8, tests: 1000, failed: 300, allTests: 1000, allFailed: 250 },
      { age: 9, tests: 1000, failed: 340, allTests: 1000, allFailed: 270 },
    ],
  },
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9040,
  },
  provenance: {
    vehicleSource: "mock",
    motSource: "mock",
    fetchedAtUtc: "2026-12-29T12:00:00Z",
  },
};

async function stubAudit(page: Page) {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: ["YP17 KRI"] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
}

async function set200Text(page: Page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
}

async function checkCar(page: Page) {
  await stubAudit(page);
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  return page.getByRole("article", { name: "Result for YP17 KRI" });
}

test("F1, F2 (#402), F6 and F12: car card, chat input and details stay inside 360 px at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 900 });
  const card = await checkCar(page);
  await expect(card).toBeVisible();
  await set200Text(page);

  // F1: active chat AskBox keeps a usable input width instead of squashing to 34 px
  const inputBox = page.locator("form [data-look]").last();
  const inputRect = await inputBox.boundingBox();
  expect(inputRect?.width ?? 0).toBeGreaterThanOrEqual(150);

  // F2 (#402): number plate stays inside the card, on one line, and unclipped
  const cardRect = await card.boundingBox();
  const plate = card.locator("span", { hasText: "YP17 KRI" }).first();
  const plateRect = await plate.boundingBox();
  expect(plateRect!.x + plateRect!.width).toBeLessThanOrEqual(cardRect!.x + cardRect!.width + 1);
  expect(plateRect!.height).toBeLessThanOrEqual(64);
  const plateClip = await plate.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(plateClip).toBeLessThanOrEqual(1);

  // F12: "Is a record wrong?" disclosure chevron stays inside its border
  const summary = card.locator("summary").first();
  const summaryRect = await summary.boundingBox();
  const chevronRect = await summary.locator("svg").last().boundingBox();
  expect(chevronRect!.x + chevronRect!.width).toBeLessThanOrEqual(
    summaryRect!.x + summaryRect!.width + 1,
  );

  // Zero horizontal page overflow
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  // F6: Car details "The other checks" section does not clip horizontally
  await card.getByRole("button", { name: /^View details/ }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  const otherChecks = dialog.locator('section[aria-labelledby="other-checks"]');
  const clipped = await otherChecks.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
});

test("F3: similar cars card stays inside 360 px at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 900 });
  const card = await checkCar(page);
  await card.getByRole("button", { name: /Similar/i }).click();
  const similar = page.getByRole("article", { name: /Similar cars for YP17 KRI/i });
  await expect(similar).toBeVisible();
  await set200Text(page);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const similarRect = (await similar.boundingBox())!;
  for (const label of ["44,000", "80,000"]) {
    const box = (await similar.getByText(label, { exact: true }).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(similarRect.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(similarRect.x + similarRect.width + 1);
  }
});

test("F4 and F8: about page facts do not collide at 768 px (200% text) and source headings align at 1440 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/about");
  await set200Text(page);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const items = page.getByRole("list", { name: "About our checks" }).locator("li");
  const boxes = await items.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }),
  );
  for (let i = 0; i < boxes.length - 1; i++) {
    const a = boxes[i]!;
    const b = boxes[i + 1]!;
    const sameRow = Math.abs(a.top - b.top) < 10;
    if (sameRow) expect(a.right).toBeLessThanOrEqual(b.left + 1);
  }

  // F8: matching heading heights between "Our main sources" and "What we do not check" at 1440 px
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  const leftHeading = page
    .locator("section", { hasText: "Our main sources" })
    .locator("h3")
    .first();
  const rightHeading = page
    .locator("section", { hasText: "What we do not check" })
    .locator("h3")
    .first();
  const lh = (await leftHeading.boundingBox())!.height;
  const rh = (await rightHeading.boundingBox())!.height;
  expect(Math.abs(lh - rh)).toBeLessThanOrEqual(2);
});

test("F5 and F6: rights window title wraps cleanly and Talk to a person does not clip at 360 px (200% text)", async ({
  page,
}) => {
  await stubAudit(page);
  await page.setViewportSize({ width: 360, height: 900 });
  await page.goto("/#rights");
  await page
    .getByRole("article", { name: /Your rights/i })
    .getByRole("button")
    .first()
    .click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  await set200Text(page);

  // F5: Close word is kept and header bar wraps cleanly without splitting "rights"
  await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();
  const titleOverflow = await dialog
    .locator("h2")
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return el.scrollHeight > parseFloat(style.lineHeight) * 2.5;
    });
  expect(titleOverflow).toBe(false);

  // F6: Talk to a person does not clip horizontally
  const talk = dialog.locator("section", { hasText: "Talk to a person" }).first();
  const clipped = await talk.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
});

test("F7: short modals hug their content on desktop instead of leaving a large empty hole", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const card = await checkCar(page);
  await card.getByRole("button", { name: /Safety recalls/i }).click();
  await page
    .getByRole("article", { name: /Recalls for YP17 KRI/i })
    .getByRole("button", { name: /^View details/ })
    .click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.height).toBeLessThan(650);
});

test("F8: pricing cards align to the top on desktop without stretching a blank hole", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/pricing");
  const left = page.locator("section", { hasText: "What you get" }).first();
  const right = page.locator("section", { hasText: "What we do not check" }).first();
  const leftBox = await left.boundingBox();
  const rightBox = await right.boundingBox();
  expect(rightBox!.height).toBeLessThan(leftBox!.height - 100);
});

test("F9: the privacy page's regulator and email links meet the 44 px minimum tap height", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/privacy");
  const regulator = page.getByRole("link", { name: /Information Commission$/ });
  const emails = await page.getByRole("link", { name: "hello@kerbscope.com" }).all();
  expect(emails).toHaveLength(2);
  for (const link of [regulator, ...emails]) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test("the email address stays in one piece at every width", async ({ page }) => {
  for (const path of ["/about", "/privacy"]) {
    await page.goto(path);
    for (const width of [320, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const link of await page.getByRole("link", { name: "hello@kerbscope.com" }).all()) {
        // One line with its room to tap is 50 px high. Two lines are 76 px.
        expect((await link.boundingBox())!.height, `${path} at ${width} px`).toBeLessThan(60);
      }
    }
  }
});

test("F12: phone car action tiles align their icons on one horizontal baseline", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const card = await checkCar(page);
  const buttons = ["Compare with another car", /Recalls/i, "Similar cars", "Report card"];
  const iconTops: number[] = [];
  for (const name of buttons) {
    const svg = card.getByRole("button", { name }).locator("svg").first();
    const box = await svg.boundingBox();
    iconTops.push(box!.y);
  }
  expect(Math.max(...iconTops) - Math.min(...iconTops)).toBeLessThanOrEqual(2);
});

test("F10: prose paragraphs and source notes stay within readable line length on desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const card = await checkCar(page);
  await card.getByRole("button", { name: /Safety recalls/i }).click();
  await page
    .getByRole("article", { name: /Recalls for YP17 KRI/i })
    .getByRole("button", { name: /^View details/ })
    .click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  const sourceNote = dialog.locator("p", { hasText: /DVSA/ }).last();
  const box = (await sourceNote.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(700);
});

test("F11: sibling cards and dialog panels share even 16 px mobile and 24 px desktop padding", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const card = await checkCar(page);
  const cardPad = await card.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  expect(cardPad).toBe(24);

  await card.getByRole("button", { name: /Similar/i }).click();
  const similar = page.getByRole("article", { name: /Similar cars for YP17 KRI/i });
  await expect(similar).toBeVisible();
  const similarPad = await similar.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
  expect(similarPad).toBe(24);

  await card.getByRole("button", { name: /^View details/ }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  for (const label of ["Mileage over time", "Viewing checklist", "What we did not check"]) {
    const panel = dialog.locator("section", { hasText: label }).first();
    const pad = await panel.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft));
    expect(pad).toBe(24);
  }
  await page.keyboard.press("Escape");

  await page.goto("/pricing");
  const pricingCard = page.locator("section", { hasText: "What you get" }).first();
  const pricingPad = await pricingCard.evaluate((el) =>
    parseFloat(getComputedStyle(el).paddingLeft),
  );
  expect(pricingPad).toBe(24);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobilePad = await pricingCard.evaluate((el) =>
    parseFloat(getComputedStyle(el).paddingLeft),
  );
  expect(mobilePad).toBe(16);
});

test("F13: wrapped headings use text-wrap balance", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/about");
  const aboutHeading = page.getByRole("heading", { name: "Vans, estates and coupes" });
  expect(await aboutHeading.evaluate((el) => getComputedStyle(el).textWrap)).toBe("balance");

  const card = await checkCar(page);
  await card.getByRole("button", { name: /^View details/ }).click();
  const dialogHeading = page.locator("dialog[open] h2").first();
  expect(await dialogHeading.evaluate((el) => getComputedStyle(el).textWrap)).toBe("balance");
});

for (const width of [360, 390]) {
  test(`with normal text, the question box keeps its whole pixels at ${width} px`, async ({
    page,
  }) => {
    // A limit for very large letters must not touch normal ones: Safari then cuts a part of a pixel off the box.
    await stubAudit(page);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const input = page.getByLabel(/number plate$/);
    const sizes = () =>
      input.evaluate((element) => {
        const form = element.closest("form")!;
        return [getComputedStyle(form).columnGap, element.getBoundingClientRect().width % 1];
      });
    expect(await sizes()).toEqual(["10px", 0]);
    const card = await checkCar(page);
    await expect(card).toBeVisible();
    expect((await sizes())[0]).toBe("10px");
    const icon = page.locator("form [data-look] > span").first();
    expect((await icon.boundingBox())!.width).toBe(40);
  });
}
