import { expect, type Page, test } from "@playwright/test";

const LIST = "/guides";
const GUIDE = "/guides/what-each-mot-result-means";
const WIDTHS = [360, 390, 640, 768, 1024, 1080, 1440, 1920];

// No backend runs here, so answer for it.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

const setText = (page: Page, size: string) =>
  page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);

/** What ends past the right edge. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const past = [...document.querySelectorAll("body *")].filter(
      (element) => element.getBoundingClientRect().right > width + 0.5,
    );
    const scrolls = document.documentElement.scrollWidth > width;
    return [
      ...past.map((element) => element.outerHTML.slice(0, 120)),
      ...(scrolls ? ["page"] : []),
    ];
  });

for (const path of [LIST, GUIDE]) {
  test(`${path} fits every width, with large text too`, async ({ page }) => {
    await page.goto(path);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const size of ["100%", "200%"]) {
        await setText(page, size);
        expect(await tooWide(page), `${width} px at ${size}`).toEqual([]);
      }
      await setText(page, "");
      const header = (await page.getByRole("banner").boundingBox())!;
      expect(header.height, `one row in the header at ${width} px`).toBeLessThan(72);
    }
  });

  test(`${path} has targets of 44 px, and links in a sentence that do not lie over each other`, async ({
    page,
  }) => {
    await page.goto(path);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const found = await page.locator("main").evaluate((main) => {
        const shown = [...main.querySelectorAll<HTMLElement>("a, button")].filter((element) =>
          element.checkVisibility(),
        );
        // A link inside a sentence can take more than one line, and each line is a box of its own.
        const isInSentence = (element: Element) =>
          element.tagName === "A" && getComputedStyle(element).display === "inline";
        // The link of a card on the list covers the whole card.
        const isCard = (element: Element) =>
          getComputedStyle(element, "::after").position === "absolute";
        const small = shown
          .filter((element) => !isInSentence(element))
          .filter((element) => element.getBoundingClientRect().height < 44);
        const lines = shown
          .filter((element) => isInSentence(element) && !isCard(element))
          .flatMap((element) => [...element.getClientRects()].map((box) => ({ element, box })));
        const over = lines.filter(({ element, box }) =>
          lines.some(
            (other) =>
              other.element !== element &&
              box.left < other.box.right - 1 &&
              other.box.left < box.right - 1 &&
              box.top < other.box.bottom - 1 &&
              other.box.top < box.bottom - 1,
          ),
        );
        return {
          small: small.map((element) => element.textContent),
          low: lines.filter(({ box }) => box.height < 24).map(({ element }) => element.textContent),
          over: over.map(({ element }) => element.textContent),
        };
      });
      expect(found.small, `${width} px`).toEqual([]);
      expect(found.low, `${width} px`).toEqual([]);
      expect(found.over, `${width} px`).toEqual([]);
    }
  });
}

test("the header leads to the list, the card to the guide, and back", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Guides" })
    .click();
  await expect(page).toHaveURL(LIST);
  // Anywhere on the card, not only on its title.
  const card = (await page.getByRole("article").boundingBox())!;
  await page.mouse.click(card.x + card.width / 2, card.y + card.height - 12);
  await expect(page).toHaveURL(GUIDE);
  await expect(page).toHaveTitle("What each MOT result means | Kerbscope");
  await page.getByRole("link", { name: "All guides" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Guides for car buyers and owners",
  );
});

test("the contents list stays in view on a wide screen and is not on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(GUIDE);
  const contents = page.getByRole("navigation", { name: "On this page" });
  await contents.getByRole("link", { name: "The same part, at different levels" }).click();
  await expect(
    page.getByRole("heading", { name: "The same part, at different levels" }),
  ).toBeInViewport();
  await expect(contents).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(contents).toBeHidden();
});

test("the end of the guide leads to the home page", async ({ page }) => {
  await page.goto(GUIDE);
  const link = page.getByRole("main").getByRole("link", { name: "Check a car" });
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page).toHaveURL("/");
  await expect(page.getByLabel(/number plate$/)).toBeVisible();
});

for (const [name, path] of [
  ["list", LIST],
  ["guide", GUIDE],
] as const) {
  for (const width of [390, 768, 1440]) {
    test(`the ${name} at ${width} px looks as approved`, async ({ page }, testInfo) => {
      // The phone project is for touch. These pictures have their own widths.
      test.skip(testInfo.project.name === "mobile" || testInfo.project.name === "iphone");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page).toHaveScreenshot(`${name}-${width}.png`, {
        fullPage: true,
        maxDiffPixelRatio: 0.01,
      });
    });
  }
}
