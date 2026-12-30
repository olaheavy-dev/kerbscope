import { expect, type Page, test } from "@playwright/test";

const LIST = "/guides";
const GUIDE = "/guides/what-each-mot-result-means";
const WIDTHS = [360, 390, 640, 768, 1024, 1080, 1440, 1920];

// No backend runs here, so answer for it.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ status: 503, json: { title: "No records in this test" } }),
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
        const shown = [...main.querySelectorAll<HTMLElement>("a, button, input")].filter(
          (element) => element.checkVisibility(),
        );
        // A link inside a sentence can take more than one line, and each line is a box of its own.
        const isInSentence = (element: Element) =>
          element.tagName === "A" && getComputedStyle(element).display === "inline";
        // The link of a card on the list covers the whole card.
        const isCard = (element: Element) =>
          getComputedStyle(element, "::after").position === "absolute";
        const small = shown
          .filter((element) => !isInSentence(element) && element.tagName !== "INPUT")
          .filter((element) => element.getBoundingClientRect().height < 44);
        const frame = main.querySelector("input")?.parentElement?.getBoundingClientRect().height;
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
          frame: frame ?? 44,
          low: lines.filter(({ box }) => box.height < 24).map(({ element }) => element.textContent),
          over: over.map(({ element }) => element.textContent),
        };
      });
      expect(found.small, `${width} px`).toEqual([]);
      expect(found.frame).toBeGreaterThanOrEqual(44);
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

test("the plate goes to the chat, and into no address, storage or outside request", async ({
  page,
}) => {
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(request.url()));
  page.on("framenavigated", (frame) => addresses.push(frame.url()));
  let body = "";
  await page.route("**/api/v1/vehicles/audit", (route) => {
    body = route.request().postData() ?? "";
    return route.fulfill({ status: 503, json: { title: "No records in this test" } });
  });
  await page.goto(GUIDE);
  const box = page.getByRole("textbox", { name: "Number plate" });
  await box.fill("yp17 kri");
  await box.press("Enter");
  // The records do not answer here, so the chat keeps the plate for another try.
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByLabel(/number plate$/)).toHaveValue("YP17KRI");
  await expect(page.getByLabel(/number plate$/)).toBeFocused();
  expect(JSON.parse(body)).toEqual({ registrationNumber: "YP17KRI" });
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe("/");
  expect(addresses.filter((address) => /yp17/i.test(address))).toEqual([]);
  const kept = await page.evaluate(() =>
    JSON.stringify([
      { ...localStorage },
      { ...sessionStorage },
      document.cookie,
      window.history.state as unknown,
    ]),
  );
  expect(kept).not.toMatch(/yp17/i);
  await page.goBack();
  await expect(page).toHaveURL(GUIDE);
  await expect(box).toHaveValue("");
});

test("a second press while the chat opens does nothing, and Back shows an empty box and no error", async ({
  page,
}) => {
  // The chat waits, as on a slow phone, so there is time for a second press.
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(
    (url) => url.pathname === "/",
    async (route) => {
      await released;
      await route.continue();
    },
  );
  await page.goto(GUIDE);
  let checks = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/vehicles/audit")) checks += 1;
  });
  const box = page.getByRole("textbox", { name: "Number plate", exact: true });
  const button = page.getByRole("button", { name: "Check this car" });
  const problem = page.getByText("Enter a number plate, so we know which car");
  await box.fill("YP17 KRI");
  await button.dblclick();
  await expect(box).toHaveValue("");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(GUIDE);
  await expect(problem).toHaveCount(0);
  release();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  expect(checks).toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(GUIDE);
  await expect(box).toHaveValue("");
  await expect(problem).toHaveCount(0);
  // The box works again.
  await button.click();
  await expect(problem).toBeVisible();
});

test("Enter before the page is ready keeps the plate and does not load the page again", async ({
  page,
}) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await released;
    await route.continue();
  });
  await page.goto(GUIDE, { waitUntil: "commit" });
  let loads = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads += 1;
  });
  const box = page.getByRole("textbox", { name: "Number plate" });
  await box.fill("YP17 KRI");
  await box.press("Enter");
  const button = page.getByRole("button", { name: "Check this car" });
  await expect(button).toBeDisabled();
  release();
  await expect(button).toBeEnabled();
  await expect(box).toHaveValue("YP17 KRI");
  expect(loads).toBe(0);
  await box.press("Enter");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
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

test("an empty box says what it needs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(GUIDE);
  await page.getByRole("button", { name: "Check this car" }).click();
  await expect(page.getByText("Enter a number plate, so we know which car")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Number plate" })).toBeFocused();
  await expect(page.getByRole("region", { name: "See the MOT history" })).toHaveScreenshot(
    "empty-box.png",
    { maxDiffPixelRatio: 0.01 },
  );
});

for (const width of [390, 768, 1440]) {
  test(`the short answer at ${width} px, with its detail closed and open`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === "mobile");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(GUIDE);
    const box = page.getByRole("region", { name: "Short answer" });
    await expect(box).toHaveScreenshot(`short-answer-${width}.png`, { maxDiffPixelRatio: 0.01 });

    const detail = page.locator("[popover]", { hasText: "Only if the car is roadworthy" });
    await expect(detail).toBeHidden();
    await box.getByRole("button", { name: "About driving with a Major fault" }).click();
    await expect(detail).toBeVisible();
    // It covers neither warning, and stays on the screen.
    const at = (await detail.boundingBox())!;
    for (const row of await box.getByRole("listitem").all()) {
      const { y, height } = (await row.boundingBox())!;
      expect(at.y >= y + height || at.y + at.height <= y).toBe(true);
    }
    expect(at.x).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    const around = (await box.boundingBox())!;
    await expect(page).toHaveScreenshot(`short-answer-open-${width}.png`, {
      clip: { x: 0, y: around.y - 16, width, height: around.height + 120 },
      maxDiffPixelRatio: 0.01,
    });

    await page.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await box.getByRole("link", { name: "check if you can drive" }).click();
    await expect(
      page.getByRole("heading", { name: "Can you drive after a fail?" }),
    ).toBeInViewport();
  });
}
