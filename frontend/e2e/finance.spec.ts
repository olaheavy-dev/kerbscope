import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { PCP_TYPED, STATES } from "../src/lib/finance/testing/reports";

// The finance check (#155) in every state of docs/design-review/2026-review/finance/NOTES.md. The answers are prepared
// here; journeys/finance.spec.ts reads the first and the third example from the real API.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const card = (page: Page) => page.getByRole("article", { name: "Finance check" });
const inWindow = (page: Page) => page.getByRole("dialog", { name: "Check a finance offer" });
const check = (page: Page) => inWindow(page).getByRole("button", { name: "Check these figures" });
const result = (page: Page) => inWindow(page).locator('[data-part="result"]');

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function openForm(page: Page) {
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("Can you check this finance offer?");
  await page.keyboard.press("Enter");
  await card(page).getByRole("button", { name: "Type in the figures" }).click();
  await expect(inWindow(page)).toBeVisible();
}

async function type(page: Page, typed: Partial<Record<string, string>>) {
  for (const [label, value] of Object.entries(typed))
    await inWindow(page)
      .getByLabel(label, { exact: true })
      .fill(value ?? "");
}

const answerWith = (page: Page, json: object, status = 200) =>
  page.route("**/api/v1/finance/check", (route) => route.fulfill({ status, json }));

type StateName =
  | keyof typeof STATES
  | "empty"
  | "half-filled"
  | "waiting"
  | "wrong-figures"
  | "too-many-payments"
  | "error"
  | "changed";
const NAMES: StateName[] = [
  "empty",
  "half-filled",
  "waiting",
  "pcp",
  "hire-purchase",
  "no-car-price",
  "totals-differ",
  "halfway-reached",
  "missed-payments",
  "all-paid",
  "wrong-figures",
  "too-many-payments",
  "error",
  "changed",
];

/** Brings the window to this state, as a person would. */
async function show(page: Page, name: StateName) {
  if (name === "waiting") await page.route("**/api/v1/finance/check", () => {});
  else if (name === "error")
    await answerWith(page, { traceId: "4bf92f3577b34da6a3ce929d0e0e4736" }, 500);
  else if (name === "too-many-payments")
    await answerWith(
      page,
      {
        errors: {
          PaymentsMissed: ["Payments made and missed come to 60, but the agreement has 48."],
        },
      },
      400,
    );
  else
    await answerWith(page, STATES[name in STATES ? (name as keyof typeof STATES) : "pcp"].report);

  await openForm(page);
  if (name === "empty") return;
  if (name === "half-filled")
    await type(page, {
      ...PCP_TYPED,
      "Number of monthly payments": "",
      "Final balloon payment": "",
    });
  else if (name === "wrong-figures")
    await type(page, {
      ...PCP_TYPED,
      "Monthly payment": "-295",
      "Number of monthly payments": "48.5",
    });
  else if (name === "too-many-payments")
    await type(page, {
      ...PCP_TYPED,
      "Monthly payments made": "58",
      "Monthly payments missed": "2",
    });
  else if (name in STATES) await type(page, STATES[name as keyof typeof STATES].typed);
  else await type(page, PCP_TYPED);
  await check(page).click();
  const words: Partial<Record<StateName, string>> = {
    "half-filled": "Two figures to add",
    waiting: "Checking your figures",
    "wrong-figures": "Check 2 figures",
    "too-many-payments": "Check one figure",
    error: "We could not check the figures",
  };
  await expect(
    result(page)
      .getByText(words[name] ?? "Total amount payable", { exact: true })
      .last(),
  ).toBeVisible();
  if (name === "changed") {
    await type(page, { Deposit: "3,000" });
    await expect(result(page).getByText("You changed a figure", { exact: true })).toBeVisible();
  }
}

/** The page, the window or a part of them is wider than its place, or a text is cut off. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    [
      document.documentElement,
      ...document.querySelectorAll(
        "dialog[open] [data-scroller], dialog[open] :is(section, fieldset, dl, table, p, dd, td, button), article[aria-label^='Finance'], article[aria-label^='Finance'] > :not(dialog)",
      ),
    ]
      .filter((box) => !box.classList.contains("sr-only") && box.scrollWidth > box.clientWidth + 1)
      .filter((box) => getComputedStyle(box).display !== "inline")
      .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}: ${box.textContent}`),
  );

/** WCAG 2.5.8 and our own rule: 44 px, but for a link in a sentence. */
const smallControls = (part: Locator) =>
  part.locator("a, button, input").evaluateAll((all) =>
    all
      .filter((element) => element.getClientRects().length > 0 && !element.closest("p"))
      .filter((element) => {
        const { width, height } = element.getBoundingClientRect();
        return Math.min(width, height) < 43.99;
      })
      .map((element) => element.outerHTML),
  );

/**
 * Scrolls the buttons of the card to the middle, as a person does to press them. The question box stays at the bottom
 * of the screen, so where the page stands by chance, it can cover a part of a button. axe measures only the rest.
 */
async function clearOfTheQuestionBox(page: Page) {
  const buttons = card(page).locator("button:not(dialog *)");
  // The card has no button while it waits for the answer.
  await buttons.evaluateAll((all) => all.at(-1)?.scrollIntoView({ block: "center" }));
  const covered = await buttons.evaluateAll((all) =>
    all
      .filter((button) => {
        const { left, right, top, bottom } = button.getBoundingClientRect();
        return [top + 2, bottom - 2].some(
          (y) => !button.contains(document.elementFromPoint((left + right) / 2, y)),
        );
      })
      .map((button) => button.textContent),
  );
  expect(covered, "the buttons that stay covered").toEqual([]);
}

async function expectNoAccessProblems(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(({ html }) => html) }))).toEqual(
    [],
  );
}

/** Makes the screen as high as the contents of the window, so that one picture shows all of them. */
async function openUp(page: Page) {
  const { width } = page.viewportSize()!;
  const height = await inWindow(page)
    .locator("[data-scroller]")
    .evaluate((box) => box.scrollHeight);
  await page.setViewportSize({ width, height: height + 160 });
  await page.evaluate(() => document.querySelector("dialog[open] [data-scroller]")!.scrollTo(0, 0));
}

/** How many buttons the card has, where it is not two. */
const BUTTONS: Partial<Record<StateName, number>> = {
  empty: 1,
  "half-filled": 1,
  waiting: 0,
  "wrong-figures": 1,
  "too-many-payments": 1,
};

for (const name of NAMES) {
  test(`${name}: easy to use and read, in the window and on the card`, async ({ page }) => {
    await show(page, name);
    await expectNoAccessProblems(page);
    expect(await smallControls(inWindow(page))).toEqual([]);
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await tooWide(page), `the window at ${width}`).toEqual([]);
    }
    // Letters twice as large, on the smallest phone.
    await page.setViewportSize({ width: 360, height: 900 });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    expect(await tooWide(page), "the window with large letters").toEqual([]);
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));

    await inWindow(page).getByRole("button", { name: "Close" }).click();
    await expect(card(page).locator("button:not(dialog *)")).toHaveCount(BUTTONS[name] ?? 2);
    await clearOfTheQuestionBox(page);
    await expectNoAccessProblems(page);
    expect(await smallControls(card(page))).toEqual([]);
    for (const width of [360, 390, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await tooWide(page), `the card at ${width}`).toEqual([]);
    }
    await page.setViewportSize({ width: 360, height: 900 });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    expect(await tooWide(page), "the card with large letters").toEqual([]);
  });

  test(`${name}: looks as approved`, async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
    await show(page, name);
    await page.mouse.move(0, 0);
    await openUp(page);
    await expect(inWindow(page)).toHaveScreenshot(`${name}-window.png`, {
      maxDiffPixelRatio: 0.01,
    });
    await page.keyboard.press("Escape");
    await expect(inWindow(page)).toBeHidden();
    await expect(card(page)).toHaveScreenshot(`${name}-card.png`, { maxDiffPixelRatio: 0.01 });
  });
}

const SHORTCUTS = ["Garage quote", "Finance offer", "Your rights", "Write a letter"];
const AUDIT = {
  vehicle: {
    registrationNumber: "YP17 KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    fuelType: "PETROL",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
  },
  motHistory: [],
  motHistoryRead: true,
  verification: {
    averageAnnualMiles: 6000,
    ulezStatus: "Compliant",
    clockingDetected: false,
    clockingFlags: [],
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
};
/** The three places of the four buttons. */
const PLACES: Record<string, (page: Page) => Promise<void>> = {
  "at the start": async () => {},
  "in a chat": async (page) => {
    await page.getByRole("button", { name: "Finance offer" }).click();
    await expect(card(page)).toBeVisible();
  },
  "with a car": async (page) => {
    await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: AUDIT }));
    await page.getByLabel(/number plate$/).fill("YP17 KRI");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByRole("article", { name: /^Result for/ })).toBeVisible();
  },
};
for (const [place, reach] of Object.entries(PLACES))
  test(`the four buttons fit ${place}`, async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await reach(page);
    const buttons = SHORTCUTS.map((name) => page.getByRole("button", { name, exact: true }));
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => (document.documentElement.style.fontSize = fontSize), size);
      for (const width of [320, 360, 390, 430, 639, 640, 768, 1023, 1024, 1119, 1120, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const at = `${width} px, text ${size}`;
        const boxes = await Promise.all(
          buttons.map((button) =>
            button.evaluate((element) => {
              const { x, y, width, height } = element.getBoundingClientRect();
              const isCut = element.scrollWidth > element.clientWidth + 1;
              return { x: Math.round(x), y: Math.round(y), width, height, isCut };
            }),
          ),
        );
        const rows = [...new Set(boxes.map(({ y }) => y))].map(
          (row) => boxes.filter(({ y }) => y === row).length,
        );
        // From 640 px, twice as large letters may need more lines.
        if (width < 640) expect(rows, at).toEqual([2, 2]);
        else if (size === "100%") expect(rows, at).toEqual([4]);
        for (const box of boxes) {
          expect(box.isCut, at).toBe(false);
          expect(box.x, at).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width, at).toBeLessThanOrEqual(width);
          expect(Math.min(box.width, box.height), at).toBeGreaterThanOrEqual(43.99);
        }
        // Not innerWidth, which grows with the page on a phone.
        const whole = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(whole, at).toBeLessThanOrEqual(width);
      }
    }
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoAccessProblems(page);
  });

for (const width of [320, 360])
  test(`the card of a car fits a ${width} px phone with very large letters`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await PLACES["with a car"]!(page);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    const car = page.getByRole("article", { name: /^Result for/ });
    // Not innerWidth, which grows with the page on a phone.
    const sideways = async () =>
      (await page.evaluate(() => document.documentElement.scrollWidth)) - width;
    expect(await sideways()).toBeLessThanOrEqual(0);
    // The longest word of the answer stays inside its heading.
    const spill = await car
      .getByRole("heading", { level: 2 })
      .evaluate((heading) => heading.scrollWidth - heading.clientWidth);
    expect(spill).toBeLessThanOrEqual(0);
    // Also with the help under the card open.
    await car.getByText("Is a record wrong?").click();
    for (const place of ["England, Scotland or Wales", "Northern Ireland"]) {
      await car.getByRole("radio", { name: place }).check();
      expect(await sideways(), place).toBeLessThanOrEqual(0);
    }
  });

// Beside the picture, which starts at 640 px, the words have the least room.
test("the longest word of an answer stays inside the card with very large letters", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 900 });
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({
      json: { ...AUDIT, verification: { ...AUDIT.verification, ulezStatus: "Unknown" } },
    }),
  );
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const heading = page
    .getByRole("article", { name: /^Result for/ })
    .getByRole("heading", { level: 2, name: /everything$/ });
  await expect(heading).toBeVisible();
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  const spill = () => heading.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(await spill()).toBeLessThanOrEqual(0);
});

test("the icon of the tour starts where the box and the buttons do", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const tour = page.getByRole("button", { name: "Show me around" });
  const first = page.getByRole("button", { name: "Garage quote", exact: true });
  for (const size of ["100%", "200%"]) {
    await page.evaluate((fontSize) => (document.documentElement.style.fontSize = fontSize), size);
    for (const width of [320, 390, 640, 768, 800, 900, 1023, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const at = `${width} px, text ${size}`;
      const [icon, target, start] = await Promise.all(
        [tour.locator("svg"), tour, first].map(async (one) => (await one.boundingBox())!),
      );
      expect(Math.abs(icon!.x - start!.x), at).toBeLessThanOrEqual(1);
      expect(target!.height, at).toBeGreaterThanOrEqual(43.99);
      expect(target!.x, at).toBeGreaterThanOrEqual(0);
      expect(target!.y, at).toBeGreaterThanOrEqual(start!.y + start!.height);
    }
  }
});

test("the Finance button keeps its edge and its icon in forced colours", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Playwright cannot set forced colours in WebKit.");
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const button = page.getByRole("button", { name: "Finance offer" });
  await expect(button.locator("svg")).toBeVisible();
  const { edge, back, line } = await button.evaluate((element) => {
    const { borderTopColor, borderTopWidth, backgroundColor } = getComputedStyle(element);
    return { edge: borderTopColor, back: backgroundColor, line: borderTopWidth };
  });
  expect(line).toBe("1px");
  expect(edge).not.toBe(back);
});

test("on a small phone, the bar never covers what the keyboard reaches in the card", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await answerWith(page, STATES["missed-payments"].report);
  await show(page, "missed-payments");
  await page.keyboard.press("Escape");
  await expect(card(page)).toBeFocused();
  await page.evaluate(() => scrollTo(0, 0));
  // Safari on a Mac passes over buttons with Tab, and reaches them with Option and Tab.
  const isMacSafari = browserName === "webkit" && process.platform === "darwin";
  for (const name of ["View details", "Change the figures"]) {
    await page.keyboard.press(isMacSafari ? "Alt+Tab" : "Tab");
    const button = card(page).getByRole("button", { name });
    await expect(button).toBeFocused();
    const bar = page.getByRole("region", { name: "Question box" });
    await expect
      .poll(async () => {
        const [ours, theirs] = [(await button.boundingBox())!, (await bar.boundingBox())!];
        return ours.y + ours.height <= theirs.y;
      })
      .toBe(true);
  }
});

for (const [name, width, height] of [
  ["a computer", 1280, 600],
  ["a phone", 390, 844],
] as const)
  test(`a clear field in the window stays where it is on a press, on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openForm(page);
    // The first field below this line, scrolled up to it: whole on the screen, 60 px above the lower edge.
    const fields = inWindow(page).getByRole("textbox");
    const index = await fields.evaluateAll((all) =>
      all.findIndex((element) => {
        const scroller = element.closest("[data-scroller]")!;
        const line = scroller.getBoundingClientRect().bottom - 60;
        const isBelow = element.getBoundingClientRect().bottom > line;
        if (isBelow) scroller.scrollTop += element.getBoundingClientRect().bottom - line;
        return isBelow;
      }),
    );
    expect(index).toBeGreaterThan(-1);
    const field = fields.nth(index);
    const top = async () => (await field.boundingBox())!.y;
    const bottom = await field.evaluate(
      (element) =>
        element.closest("[data-scroller]")!.getBoundingClientRect().bottom -
        element.getBoundingClientRect().bottom,
    );
    expect(Math.abs(bottom - 60)).toBeLessThanOrEqual(1);
    const before = await top();
    await field.click();
    await expect(field).toBeFocused();
    // The page moves a covered field on the next frame.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  });

test("the answer comes into view, and has the focus", async ({ page }) => {
  await show(page, "pcp");
  await expect(result(page)).toBeFocused();
  await expect(result(page).getByText("£23,170").first()).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(card(page).getByText("£23,170 total amount payable").first()).toBeInViewport();
});

test("the keyboard alone types the figures, checks them and reaches the card again", async ({
  page,
  browserName,
}) => {
  await answerWith(page, STATES.pcp.report);
  await openForm(page);
  // The form moves under a mouse that stands still. Over an (i) it would open the text, and Escape closes that first.
  await page.mouse.move(0, 0);
  await inWindow(page).getByLabel("Deposit", { exact: true }).focus();
  for (const figure of ["2,000", "500", "295", "48", "6,500"]) {
    await page.keyboard.type(figure);
    // Past the (i) button of the next field, and the link in its text, when it has them.
    for (let press = 0; press < 5; press++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement?.matches("dialog input"))) break;
    }
  }
  await expect(inWindow(page).getByLabel("Fee at the end (optional)")).toBeFocused();
  await page.keyboard.type("10");
  await page.keyboard.press("Enter");
  await expect(result(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(inWindow(page)).toBeHidden();
  // The button that opened it is gone, so the focus goes to the card.
  await expect(card(page)).toBeFocused();
  // Safari on a Mac passes over buttons with Tab, and reaches them with Option and Tab.
  const isMacSafari = browserName === "webkit" && process.platform === "darwin";
  await page.keyboard.press(isMacSafari ? "Alt+Tab" : "Tab");
  await expect(card(page).getByRole("button", { name: "View details" })).toBeFocused();
});

test("a wrong figure takes the focus, and the card leads back to it", async ({ page }) => {
  await show(page, "wrong-figures");
  const field = inWindow(page).getByLabel("Monthly payment", { exact: true });
  await expect(field).toBeFocused();
  await expect(field).toBeInViewport();
  await page.goBack();
  await expect(inWindow(page)).toBeHidden();
  await card(page).getByRole("button", { name: "Correct the figures" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("-295");
});

const EXPLAINED = [
  "Dealer contribution",
  "Final balloon payment",
  "Fee at the end",
  "Total amount payable",
  "APR",
];

for (const width of [360, 1440]) {
  test(`each finance word is explained on the screen at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openForm(page);
    for (const name of EXPLAINED) {
      const button = inWindow(page).getByRole("button", { name: `About: ${name}` });
      await button.click();
      const text = inWindow(page).locator("[popover]:popover-open");
      await expect(text).toBeVisible();
      const box = (await text.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(800);
      // The field stays in sight, so a person can type what they read about.
      const field = inWindow(page).getByLabel(new RegExp(`^${name}(?: \\(optional\\))?$`));
      const place = (await field.boundingBox())!;
      const isApart = box.y >= place.y + place.height || box.y + box.height <= place.y;
      expect(isApart, name).toBe(true);
      expect(await smallControls(text)).toEqual([]);
      if (name === "APR") await expectNoAccessProblems(page);
      await page.keyboard.press("Escape");
      await expect(text).toBeHidden();
      await expect(inWindow(page)).toBeVisible();
    }
  });
}

test("the typed figures are in no address, storage or cookie", async ({ page, context }) => {
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(request.url()));
  const lines: string[] = [];
  page.on("console", (line) => lines.push(line.text()));
  await answerWith(page, STATES.pcp.report);
  await openForm(page);
  await type(page, { ...PCP_TYPED, Deposit: "7391.17" });
  await check(page).click();
  await expect(result(page)).toBeFocused();
  const kept = await page.evaluate(() =>
    JSON.stringify([
      location.href,
      history.state,
      { ...localStorage },
      { ...sessionStorage },
      document.title,
    ]),
  );
  const cookies = JSON.stringify(await context.cookies());
  expect([kept, cookies, ...addresses, ...lines].join(" ")).not.toMatch(/7391/);
});
