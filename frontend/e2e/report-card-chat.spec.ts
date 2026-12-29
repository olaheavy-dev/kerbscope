import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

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
    defects:
      index === 1
        ? [
            {
              text: "Nearside front tyre worn close to legal limit",
              severity: "ADVISORY",
              zone: "front_left_tyre",
              note: null,
            },
          ]
        : [],
    expiryDate: index === 0 ? "2026-03-13" : "2027-03-13",
    odometerUnit: "mi",
    odometerAvailable: true,
    completedAtUtc: null,
  })),
  motHistoryRead: true,
  recall: "Unknown",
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

type Audit = typeof AUDIT;
const [OLDER, NEWEST] = AUDIT.motHistory as [Audit["motHistory"][0], Audit["motHistory"][0]];
const item = (text: string, severity: string, zone: string) => ({
  text,
  severity,
  zone,
  note: null,
});
const HOSE = item(
  "Offside front brake hose damaged and likely to fail",
  "DANGEROUS",
  "front_right_brake",
);
const MANY = [
  item(
    "Nearside front suspension arm pin or bush worn but not resulting in excessive movement",
    "ADVISORY",
    "front_left_suspension",
  ),
  item("Offside rear tyre worn close to legal limit", "ADVISORY", "rear_right_tyre"),
  item("Oil leak, but not excessive", "ADVISORY", "engine_bay"),
  item(
    "Nearside rear sill corroded within 30cm of suspension mounting",
    "MAJOR",
    "chassis_underbody",
  ),
  HOSE,
  item(
    "Windscreen has damage to an area less than a 40mm circle outside zone 'A'",
    "MINOR",
    "windscreen",
  ),
  item("Child seat fitted not allowing full inspection of adult belt", "ADVISORY", "other"),
  item("Undertrays fitted obscuring some underside components", "ADVISORY", "other"),
];
/** The cars that the saved picture must look right for, besides the one with a single item. */
const KINDS: Record<string, Audit> = {
  clean: { ...AUDIT, motHistory: [OLDER, { ...NEWEST, defects: [] }] },
  "many-faults": {
    ...AUDIT,
    vehicle: { ...AUDIT.vehicle, motStatus: "Not valid", motExpiryDate: "2026-03-13" },
    motHistory: [
      OLDER,
      { ...NEWEST, result: "FAILED", expiryDate: null as unknown as string, defects: MANY },
    ],
  },
  "mileage-drop": {
    ...AUDIT,
    vehicle: {
      ...AUDIT.vehicle,
      model: "GOLF GT EDITION BLUEMOTION TECHNOLOGY TDI",
      fuelType: "DIESEL",
    },
    motHistory: [OLDER, { ...NEWEST, odometerMiles: 12_050, defects: [] }],
    verification: {
      ...AUDIT.verification,
      clockingDetected: true,
      clockingFlags: [
        "The mileage went down from 22,100 on 2025-03-14 to 12,050 on 2026-03-14.",
      ] as never[],
    },
  },
  "no-mot": {
    ...AUDIT,
    vehicle: {
      ...AUDIT.vehicle,
      // We have no drawing of this car, so it gets the usual hatchback.
      make: "KIA",
      model: "PICANTO",
      motStatus: "No details held by DVLA",
      motExpiryDate: null as unknown as string,
    },
    motHistory: [],
  },
};

async function openCard(page: Page, audit: Audit = AUDIT) {
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: audit }));
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await page.getByRole("button", { name: "Report card" }).click();
  const card = page.getByRole("article", { name: "Report card for LD21 VWI" });
  await expect(card).toBeVisible();
  return card;
}

const expectNoAccessProblems = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
};

/** The picture of the car has arrived, so a screenshot is whole. */
const pictureLoaded = (around: Locator) =>
  expect
    .poll(() =>
      around
        .locator("img")
        .evaluateAll((all) => all.every((image) => (image as HTMLImageElement).complete)),
    )
    .toBe(true);

test("the card, its window and the saved picture look as approved", async ({ page }) => {
  // Tall enough for all of it: a short screen cuts it, or puts the Ask bar over it.
  await page.setViewportSize({ ...page.viewportSize()!, height: 2200 });
  const card = await openCard(page);
  await pictureLoaded(card);
  await expect(card).toHaveScreenshot("report-card.png", { maxDiffPixelRatio: 0.01 });

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    card.getByRole("button", { name: "Save as a picture" }).click(),
  ]);
  const file = test.info().outputPath("saved.png");
  await download.saveAs(file);
  expect(await readFile(file)).toMatchSnapshot("report-card-saved.png", {
    maxDiffPixelRatio: 0.01,
  });

  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog").getByRole("article", { name: "Report card" });
  await pictureLoaded(whole);
  await expect(whole).toHaveScreenshot("report-card-window.png", { maxDiffPixelRatio: 0.01 });
});

for (const [name, audit] of Object.entries(KINDS)) {
  test(`the saved picture looks right for another kind of car: ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== "light", "The saved picture is the same in every theme.");
    const card = await openCard(page, audit);
    await card.getByRole("checkbox", { name: /^Show the number plate/ }).check();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      card.getByRole("button", { name: "Save as a picture" }).click(),
    ]);
    const file = test.info().outputPath("saved.png");
    await download.saveAs(file);
    expect(await readFile(file)).toMatchSnapshot(`report-card-saved-${name}.png`, {
      maxDiffPixelRatio: 0.01,
    });
  });
}

/** White words that touch the pale light, where nobody can read them. */
const wordsOnTheLight = (card: Locator) =>
  card.getByTestId("card-top").evaluate((top) => {
    const found: string[] = [];
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const words = walker.currentNode;
      if (words.parentElement!.closest("[data-testid=card-pin], .bg-plate-bg")) continue;
      const range = document.createRange();
      range.selectNodeContents(words);
      for (const { left, right, top: up, bottom } of range.getClientRects()) {
        const corners = [
          [left + 1, up + 2],
          [right - 1, up + 2],
          [left + 1, bottom - 2],
          [right - 1, bottom - 2],
        ] as const;
        if (
          corners.some(([x, y]) =>
            document.elementsFromPoint(x, y).some((one) => one.matches("path.fill-logo-beam")),
          )
        )
          found.push(words.textContent!);
      }
    }
    return found;
  });

/** The words that a box cuts, or that lie on top of other words. */
const wordsCutOrCovered = (box: Locator) =>
  box.evaluate((root) => {
    const lines: { words: string; node: Node; rect: DOMRect }[] = [];
    const found: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement!;
      if (!node.textContent!.trim() || parent.closest("[data-testid=card-pin], .sr-only")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      let edge = root.getBoundingClientRect().right;
      for (let one: Element | null = parent; one && one !== root; one = one.parentElement)
        if (getComputedStyle(one).overflowX === "hidden")
          edge = Math.min(edge, one.getBoundingClientRect().right);
      for (const rect of range.getClientRects()) {
        if (rect.width === 0) continue;
        if (rect.right > edge + 0.5) found.push(`cut: ${node.textContent}`);
        lines.push({ words: node.textContent!, node, rect });
      }
    }
    lines.forEach((one, index) => {
      for (const other of lines.slice(index + 1)) {
        if (one.node === other.node) continue;
        const across =
          Math.min(one.rect.right, other.rect.right) - Math.max(one.rect.left, other.rect.left);
        const down =
          Math.min(one.rect.bottom, other.rect.bottom) - Math.max(one.rect.top, other.rect.top);
        // The boxes of two lines may touch: only a third of a letter is a real overlap.
        if (across > 1 && down > Math.min(one.rect.height, other.rect.height) / 3)
          found.push(`covered: ${one.words} / ${other.words}`);
      }
    });
    return [...new Set(found)];
  });

for (const width of [320, 360, 390, 1280]) {
  for (const size of ["100%", "200%"]) {
    test(`every word can be read, and white words stay on the blue, at ${width} px with letters at ${size}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 2600 });
      for (const audit of [AUDIT, KINDS["mileage-drop"]!, KINDS["many-faults"]!]) {
        const card = await openCard(page, audit);
        await card.getByRole("checkbox", { name: /^Show the number plate/ }).check();
        await page.addStyleTag({ content: `html { font-size: ${size} }` });
        await card.scrollIntoViewIfNeeded();
        expect(await wordsOnTheLight(card)).toEqual([]);
        expect(await wordsCutOrCovered(card)).toEqual([]);
        for (const grade of await card.locator("section li strong").all()) {
          const lines = await grade.evaluate((one) => {
            const range = document.createRange();
            range.selectNodeContents(one);
            return new Set([...range.getClientRects()].map(({ top }) => top)).size;
          });
          expect(lines, `"${await grade.textContent()}" is on one line`).toBe(1);
        }
        // The card's own content, not the page: with 200% letters the plate of the car card above is wider than 360 px.
        // The beam goes past the edge on purpose, and is cut there.
        const right = await card
          .locator("*:not(path)")
          .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
        expect(right).toBeLessThanOrEqual(width);
      }
    });
  }
}

test("the card needs no colour and no movement, and every control is 44 px", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Playwright cannot set forced colours in WebKit.");
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  const card = await openCard(page, KINDS["many-faults"]);
  await expect(card.getByText("Do not buy it until the MOT faults are fixed")).toBeVisible();
  await expect(card.getByText("Dangerous")).toBeVisible();
  expect(await wordsOnTheLight(card)).toEqual([]);
  expect(await card.evaluate((one) => one.getAnimations({ subtree: true }).length)).toBe(0);
  for (const control of [...(await card.getByRole("button").all()), card.locator("label")]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test("on a laptop the questions stand under the answer, with no gap beside the results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const card = await openCard(page);
  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog").getByRole("article", { name: "Report card" });
  const headings = await whole.getByRole("heading").allTextContents();
  // To read, the results still come before the questions, as on a phone.
  expect(headings.indexOf("Ask the seller")).toBeGreaterThan(headings.indexOf("Mileage"));
  const answer = (await whole.getByText(/^Worth viewing/).boundingBox())!;
  const ask = (await whole.getByRole("heading", { name: "Ask the seller" }).boundingBox())!;
  expect(ask.y - (answer.y + answer.height)).toBeLessThan(60);
});

for (const theme of ["light", "dark"] as const) {
  test(`the card and its window have no access problems (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    const card = await openCard(page);
    await card.getByRole("checkbox", { name: /^Show the number plate/ }).check();
    await expect(card).toContainText("LD21 VWI");
    await expectNoAccessProblems(page);
    await card.getByRole("button", { name: "View details" }).click();
    await expect(page.getByRole("dialog")).toContainText("Ask the seller");
    await expectNoAccessProblems(page);
    await page.keyboard.press("Escape");
    await expect(card.getByRole("button", { name: "View details" })).toBeFocused();
  });
}

test("nothing is wider than a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const card = await openCard(page);
  const width = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await width()).toBeLessThanOrEqual(320);
  await card.getByRole("button", { name: "View details" }).click();
  const region = page.getByRole("region", { name: "Details" });
  expect(await region.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
});

for (const [button, start] of [
  ["Save as a picture", "\x89PNG"],
  ["Save as a PDF", "%PDF"],
] as const) {
  test(`"${button}" gives a whole file`, async ({ page }) => {
    const card = await openCard(page);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      card.getByRole("button", { name: button }).click(),
    ]);
    const file = test.info().outputPath(download.suggestedFilename());
    await download.saveAs(file);
    const bytes = (await readFile(file)).toString("latin1");
    expect(bytes.slice(0, 4)).toBe(start);
    // An empty picture is far smaller. The journeys check the words.
    expect(bytes.length).toBeGreaterThan(100_000);
    await expect(card.getByRole("status")).toContainText("Your report card is ready");
  });
}

test("the window stays on a narrow screen with very large text", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const card = await openCard(page);
  await card.getByRole("button", { name: "View details" }).click();
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  await page
    .getByRole("dialog")
    .getByRole("checkbox", { name: /^Show the number plate/ })
    .check();
  expect(
    await wordsCutOrCovered(page.getByRole("dialog").getByRole("article", { name: "Report card" })),
  ).toEqual([]);
  // The beam goes past the edge on purpose, and is cut there.
  const right = await page
    .locator("dialog[open] article *:not(path)")
    .evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));
  expect(right).toBeLessThanOrEqual(360);
});

test("a card saves from the window as well as from the chat", async ({ page }) => {
  const card = await openCard(page);
  const saved = async (button: Locator) => {
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    return download.suggestedFilename();
  };
  expect(await saved(card.getByRole("button", { name: "Save as a picture" }))).toMatch(/\.png$/);
  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog");
  const name = await saved(whole.getByRole("button", { name: "Save as a PDF" }));
  expect(name).toMatch(/\.pdf$/);
  expect(name).not.toMatch(/ld21/i);
  await expect(whole).toContainText("Your report card is ready, without the number plate.");
});
