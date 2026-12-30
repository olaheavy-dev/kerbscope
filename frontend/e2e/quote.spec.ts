import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import { car, motTest } from "../src/lib/reportCard/testing/cars";

const WRONG_TOTAL = {
  subtotalExVatGbp: 321,
  vatAmountGbp: 64.2,
  totalGbp: 385.2,
  vatDifferenceGbp: null,
  totalDifferenceGbp: 94.8,
  result: "WrongTotal",
};

/** The large window that holds the form. */
const inWindow = (page: Page) => page.getByRole("dialog");

/** The page, or the open window, is wider than the screen. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll("dialog[open] [data-scroller]")]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}`),
  );

async function openQuote(page: Page) {
  await page.goto("/#quote");
  await page.getByRole("button", { name: "Type in the quote" }).click();
}

async function checkQuote(page: Page) {
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({ status: 200, json: WRONG_TOTAL }),
  );
  await openQuote(page);
  await inWindow(page)
    .getByLabel("What is it for? (optional)")
    .fill("Front brake pads and fitting");
  await inWindow(page).getByLabel("Price, in pounds").fill("£321.00");
  await inWindow(page).getByLabel("Total on the quote, in pounds (optional)").fill("480");
  await page.keyboard.press("Enter");
}

test("a wrong total is explained, in view, on every screen size", async ({ page }) => {
  await checkQuote(page);
  const heading = inWindow(page).getByRole("heading", {
    name: "The total is £94.80 more than it should be",
  });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(inWindow(page).getByText(/^I make the total £385.20/)).toBeVisible();

  expect(await tooWide(page)).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

test("every control is big enough to tap, and mistakes are named", async ({ page }) => {
  await openQuote(page);
  await inWindow(page).getByRole("button", { name: "Add a discount" }).click();
  await inWindow(page).getByRole("button", { name: "Check the quote" }).click();
  await expect(inWindow(page).getByText("Enter the price.")).toBeVisible();
  await expect(inWindow(page).getByText("Enter the discount.")).toBeVisible();
  await expect(inWindow(page).getByLabel("Price, in pounds")).toBeFocused();

  expect(await smallControls(page)).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

test("the old address and the menu open the card, and the menu keeps the conversation", async ({
  page,
}) => {
  await page.goto("/quote");
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeVisible();
  // The address does not open a second card on the next visit.
  await expect(page).toHaveURL(/\/chat$/);
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Garage quote" })
    .click();
  await expect(page.getByRole("article", { name: "Garage quote 2" })).toBeInViewport();
  await expect(page.getByTestId("chat-turn")).toHaveCount(2);

  await page.goto("/about");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Garage quote" })
    .click();
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeInViewport();
});

test("the window closes with Esc and Back, keeps the lines, and gives back the focus", async ({
  page,
}) => {
  await openQuote(page);
  await inWindow(page).getByLabel("Price, in pounds").fill("45.50");
  await page.keyboard.press("Escape");
  await expect(inWindow(page)).toBeHidden();
  const goOn = page.getByRole("button", { name: "Go on with the quote" });
  await expect(goOn).toBeFocused();
  await goOn.click();
  await expect(inWindow(page).getByLabel("Price, in pounds")).toHaveValue("45.50");
  await page.goBack();
  await expect(inWindow(page)).toBeHidden();
  await expect(goOn).toBeVisible();
});

/** Four lines, compared with a made-up last MOT. */
async function compareLines(
  page: Page,
  texts = ["Front brake discs", "Rear tyre", "Battery", "Labour"],
) {
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({
      status: 200,
      json: car({
        vehicle: {
          registrationNumber: "YP17 KRI",
          make: "FORD",
          model: "FIESTA",
          yearOfManufacture: 2017,
          bodyArchetype: "Hatchback",
        },
        motHistory: [
          motTest("2026-03-14", {
            testNumber: "1",
            result: "PASSED",
            odometerMiles: 54120,
            defects: [
              {
                text: "Nearside front brake disc worn, pitted or scored, but not seriously weakened",
                severity: "ADVISORY",
                zone: "front_left_brake",
              },
              { text: "Offside rear tyre worn", severity: "MAJOR", zone: "rear_right_tyre" },
            ],
          }),
        ],
        motHistoryRead: true,
        provenance: { vehicleSource: "mock", motSource: "mock" },
      }),
    }),
  );
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({ status: 200, json: WRONG_TOTAL }),
  );
  await openQuote(page);
  await inWindow(page).getByLabel("Number plate (optional)").fill("yp17 kri");
  for (const [index, text] of texts.entries()) {
    if (index > 0) await inWindow(page).getByRole("button", { name: "Add a line" }).click();
    await inWindow(page).getByLabel("What is it for? (optional)").nth(index).fill(text);
    await inWindow(page).getByLabel("Price, in pounds").nth(index).fill("80.25");
  }
  await inWindow(page).getByRole("button", { name: "Check the quote" }).click();
  await expect(inWindow(page).getByTestId("line-match")).toHaveCount(texts.length);
}

/**
 * The chat brings a field that takes the focus into view one frame later (ChatPage.tsx). A test that scrolls
 * before that frame is scrolled back, and then measures a control that is off the screen.
 */
const afterTheFocusScroll = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));

const smallControls = (page: Page) =>
  inWindow(page)
    .locator("a, button, input[type=text], label:has(input)")
    .evaluateAll((all) =>
      all
        // A link that this screen size hides has no size, and one in a sentence can be small.
        .filter((element) => element.getClientRects().length > 0 && !element.closest("p"))
        .filter((element) => element.getBoundingClientRect().height < 44)
        .map((element) => element.textContent),
    );

test("the last MOT comparison and the message fit every screen size", async ({ page }) => {
  await compareLines(page);
  const mot = inWindow(page).getByRole("region", { name: "Your quote and the last MOT" });
  await expect(mot.getByText("Looks like an MOT item")).toBeVisible();
  const lines = inWindow(page).getByRole("group", { name: /^Line \d$/ });
  await expect(lines.first().getByText("Looks like this MOT item")).toBeVisible();
  await mot.getByRole("button", { name: "See the result for each line" }).click();
  const heading = inWindow(page).getByRole("heading", { name: "Lines on your quote" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  expect(await smallControls(page)).toEqual([]);
  await inWindow(page).getByRole("button", { name: "Write the message" }).click();
  await expect(inWindow(page).getByLabel("Your message")).toBeVisible();

  expect(await tooWide(page)).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);
});

for (const width of [360, 768, 1024, 1440]) {
  test(`every answer can be read at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await compareLines(page);
    // A device with large text also gets the narrow layout, so only the narrow one needs both sizes.
    for (const size of width === 360 ? ["100%", "200%"] : ["100%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      expect(await tooWide(page), `at ${size}`).toEqual([]);
      const wideBoxes = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll("dialog[open] :is(fieldset, [data-testid])")];
        return boxes
          .filter((box) => box.scrollWidth > box.clientWidth)
          .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}`);
      });
      expect(wideBoxes, `at ${size}`).toEqual([]);
    }
  });
}

test("the field that a person types in stays where it is when the quote changes", async ({
  page,
}) => {
  await compareLines(page);
  const field = inWindow(page).getByLabel("What is it for? (optional)").nth(3);
  await field.scrollIntoViewIfNeeded();
  await field.focus();
  await afterTheFocusScroll(page);
  const before = (await field.boundingBox())!.y;
  await page.keyboard.type("s");
  await expect(inWindow(page).getByText("You changed the quote", { exact: true })).toBeAttached();
  await expect(inWindow(page).getByTestId("line-match")).toHaveCount(4);
  await expect(inWindow(page).getByTestId("quote-car")).toBeVisible();
  expect(Math.abs((await field.boundingBox())!.y - before)).toBeLessThanOrEqual(2);
});

for (const [where, block] of [
  ["in the middle", "center"],
  ["near the top", "start"],
] as const) {
  test(`the box that a person presses ${where} stays where it is, with the focus elsewhere`, async ({
    page,
  }) => {
    await compareLines(page);
    const field = inWindow(page).getByLabel("What is it for? (optional)").first();
    await field.focus();
    await afterTheFocusScroll(page);
    const box = inWindow(page).getByRole("checkbox").nth(3);
    await box.evaluate((element, where) => element.scrollIntoView({ block: where }), block);
    // A person can press only a box that is on the screen.
    await expect(box).toBeInViewport();
    const top = async () => (await box.boundingBox())!.y;
    const before = await top();
    await box.dispatchEvent("click");
    await expect(box).toBeChecked();
    // The answers stay, and the window says that they are old (#517).
    await expect(inWindow(page).getByText("You changed the quote", { exact: true })).toBeAttached();
    await expect(inWindow(page).getByTestId("line-match")).toHaveCount(4);
    await expect(field).toBeFocused();
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
  });
}

// A wide window is centred and as high as its content, so a lower content would move everything in it.
test("two keystrokes move nothing in a tall window with one line", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 2000 });
  await compareLines(page, ["Front brake discs"]);
  const price = inWindow(page).getByLabel("Price, in pounds");
  await price.focus();
  await afterTheFocusScroll(page);
  const top = async () => (await price.boundingBox())!.y;
  const before = await top();
  for (const key of ["1", "2"]) {
    await price.press(key);
    expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
  }
  await expect(inWindow(page).getByText("You changed the quote", { exact: true })).toBeAttached();
});

test('"Check the quote" stays where it is after a change', async ({ page }) => {
  await compareLines(page);
  await inWindow(page).getByRole("checkbox").nth(3).dispatchEvent("click");
  const check = inWindow(page).getByRole("button", { name: "Check the quote" });
  await check.evaluate((element) => element.scrollIntoView({ block: "end" }));
  // No answer comes, so that the page stays as the press left it.
  await page.route("**/api/v1/verifiers/quote-check", () => {});
  await page.route("**/api/v1/vehicles/audit", () => {});
  const top = async () => (await check.boundingBox())!.y;
  const before = await top();
  await check.dispatchEvent("click");
  await expect(
    inWindow(page).getByRole("status").filter({ hasText: "Checking the quote" }),
  ).toBeAttached();
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
});
