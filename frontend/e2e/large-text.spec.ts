import { expect, type Page, test } from "@playwright/test";

import { car, HOSE, motTest } from "../src/lib/reportCard/testing/cars";

// Text of 200% on a narrow phone (#572): the question box has room for a number plate, and words stay inside the card
// or button that they belong to. No backend runs here, so the answers are prepared.
const PLATE = "LD21 VWI";
const RECALL = {
  number: "R/2021/320",
  launchedOn: "2021-09-10",
  listedFor: ["GOLF"],
  defect: "The brake pedal may come loose.",
  remedy: "Vehicles must be checked.",
  vehicleCount: 145,
  saysDoNotDrive: false,
  hasBuildDates: true,
};
const AUDIT = car({
  vehicle: {
    registrationNumber: PLATE,
    make: "VOLKSWAGEN",
    model: "GOLF LIFE",
    yearOfManufacture: 2021,
    bodyArchetype: "hatchback",
  },
  motHistory: [motTest("2026-04-05", { expiryDate: "2027-04-04", defects: [HOSE] })],
  modelRecalls: { status: "Ready", model: "GOLF", readOn: "2026-12-24", items: [RECALL] },
});

const box = (page: Page) => page.getByRole("textbox", { name: /number plate$/ });
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

async function checkCar(page: Page) {
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
  await box(page).fill(PLATE);
  await press(page, "Check");
  await expect(page.getByRole("article", { name: /^Result for/ })).toBeVisible();
}

async function openHelp(page: Page, place: string) {
  await checkCar(page);
  await page.getByText("Is a record wrong?").click();
  await page.getByRole("radio", { name: place }).check();
}

async function answerRights(page: Page) {
  await page.route("**/api/v1/verifiers/cra-window", (route) =>
    route.fulfill({
      json: {
        tier: "ShortTermRightToReject",
        lastDayToReject: "2027-01-20",
        lastDayOfSixMonths: "2027-06-21",
      },
    }),
  );
  await press(page, "Your rights");
  await press(page, "Answer four questions");
  const questions = page.getByRole("dialog");
  await questions.getByLabel("A dealer").check();
  await questions.getByLabel("When did you get the car?").fill("2026-12-21");
  await questions.getByLabel("When did you first notice the fault?").fill("2026-12-27");
  await questions.getByLabel("PCP finance").check();
  await questions.getByRole("button", { name: "Check your rights" }).click();
  await expect(questions.getByText("You are here")).toBeVisible();
  await questions.getByRole("button", { name: "Close" }).click();
  const help = page.getByRole("region", { name: "Talk to a person" });
  await help.getByRole("radio", { name: "Northern Ireland" }).check();
  for (const row of await help.locator("summary").all()) await row.click();
}

const PLACES: Record<string, (page: Page) => Promise<void>> = {
  "at the start": async () => {},
  "after a car": checkCar,
  "with the help for Great Britain": (page) => openHelp(page, "England, Scotland or Wales"),
  "with the help for Northern Ireland": (page) => openHelp(page, "Northern Ireland"),
  "with the recalls": async (page) => {
    await checkCar(page);
    await press(page, "Safety recalls");
    await expect(page.getByRole("heading", { name: "Ask the seller" })).toBeVisible();
  },
  "with the cards that start a check": async (page) => {
    for (const name of ["Garage quote", "Finance offer", "Your rights"]) await press(page, name);
    await expect(page.getByRole("button", { name: "Answer four questions" })).toBeVisible();
  },
  "after a rights answer": answerRights,
};

/** Words that still break in the middle at 200% on 320 px (#608). */
const BROKEN: Record<string, string[]> = {
  "at the start": ["Dangerous"],
  "after a rights answer": ["faulty", "return", "refund", "January", "2027", "Ombudsman"],
};

/** The words, buttons and boxes that leave a box around them that a person can see: one with an edge or a colour. */
const outside = (page: Page) =>
  page.evaluate(() => {
    const isSeen = (element: Element) => {
      const { display, borderLeftWidth, backgroundColor } = getComputedStyle(element);
      return (
        display !== "inline" &&
        (parseFloat(borderLeftWidth) > 0 || backgroundColor !== "rgba(0, 0, 0, 0)")
      );
    };
    const found = new Set<string>();
    const range = document.createRange();
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode;
      const parent = text.parentElement!;
      if (!text.textContent!.trim() || !parent.checkVisibility()) continue;
      if (parent.closest("svg, script, style, dialog:not([open])")) continue;
      // Words for a screen reader only are one pixel wide.
      if ([parent, parent.parentElement!].some(({ offsetWidth }) => offsetWidth === 1)) continue;
      range.selectNodeContents(text);
      let inside = [...range.getClientRects()];
      // A word that does not fit goes on in the next line, letter by letter.
      for (const { 0: word, index } of text.textContent!.matchAll(/[\p{L}\p{N}]+/gu)) {
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1)
          found.add(`${word}: broken in two`);
      }
      for (
        let box: Element | null = parent;
        box && box !== document.body;
        box = box.parentElement
      ) {
        if (!isSeen(box)) continue;
        const { left, right } = box.getBoundingClientRect();
        const spill = Math.max(
          ...inside.map((part) => Math.max(part.right - right, left - part.left)),
        );
        if (spill > 0.5) found.add(`${text.textContent}: ${Math.round(spill)} px`);
        inside = [box.getBoundingClientRect()];
      }
    }
    return [...found];
  });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime("2026-12-28T12:00:00Z");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

for (const [place, reach] of Object.entries(PLACES))
  test(`very large letters fit a narrow phone ${place}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await reach(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    for (const width of [320, 360]) {
      const at = `${width} px`;
      await page.setViewportSize({ width, height: 800 });
      // Empty, so that the words in the box count too.
      await box(page).fill("");
      const known = (BROKEN[place] ?? []).map((word) => `${word}: broken in two`);
      expect(
        (await outside(page)).filter((what) => !known.includes(what)),
        at,
      ).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBe(width);

      await box(page).fill(PLATE);
      const { room, needs } = await box(page).evaluate((input) => ({
        room: input.clientWidth,
        needs: input.scrollWidth,
      }));
      expect(needs, `${at}: the plate`).toBeLessThanOrEqual(room);
      // The letters are as large as the person asked for.
      await expect(box(page)).toHaveCSS("font-size", "40px");
      const button = page.getByRole("button", { name: "Check", exact: true });
      expect((await button.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
    }
  });

// The button goes under the box from about 103% on a phone of 320 px, 115% on one of 360 px and 125% on one of 390 px.
test("the bar stays easy to tap, and hides nothing, at each size of text", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await checkCar(page);
  const wrong: string[] = [];
  for (const width of [320, 360, 390])
    for (const size of [100, 102, 103, 105, 109, 112.5, 114, 124, 125, 130, 150, 175, 200]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}%`), size);
      const { bar, room, lowest } = await box(page).evaluate((input) => {
        const bar = input.closest<HTMLElement>(".sticky, [class*='bottom-0']")!;
        const answer = document.querySelector("article button")!;
        return {
          bar: bar.getBoundingClientRect().height,
          room: parseFloat(getComputedStyle(answer).scrollMarginBottom),
          lowest: Math.min(
            ...[...bar.querySelectorAll("button")]
              .filter((button) => button.checkVisibility())
              .map((button) => button.getBoundingClientRect().height),
          ),
        };
      });
      await box(page).fill(PLATE);
      const cut = await box(page).evaluate((input) => input.scrollWidth - input.clientWidth);
      await box(page).fill("");
      if (cut > 0) wrong.push(`${width} px at ${size}%: ${cut} px of the plate do not show`);
      if (lowest < 44) wrong.push(`${width} px at ${size}%: a button of ${lowest} px`);
      if (bar > room)
        wrong.push(`${width} px at ${size}%: the bar is ${bar} px, with room for ${room}`);
    }
  expect(wrong).toEqual([]);
});
