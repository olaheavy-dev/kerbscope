import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// No backend runs here. A question that reaches the assistant fails the test.
test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/**", (route) =>
    route.request().url().endsWith("/sample-cars")
      ? route.fulfill({ json: { plates: [] } })
      : route.abort(),
  );
});

const credits = (page: Page) => page.getByRole("dialog", { name: "Credits" });
const card = (page: Page) => page.getByRole("article", { name: "Credits" });
const footerLink = (page: Page) =>
  page.getByRole("contentinfo").getByRole("link", { name: "Credits" });

const largeText = (page: Page, size: string) =>
  page.evaluate((fontSize) => {
    document.documentElement.style.fontSize = fontSize;
  }, size);

/** What sticks out of the page or of the open window. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    [document.documentElement, ...document.querySelectorAll("dialog[open] [data-scroller]")]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => `${box.tagName} ${box.scrollWidth} in ${box.clientWidth}`),
  );

for (const path of ["/", "/privacy", "/nothing-here"]) {
  test(`the footer link on ${path} opens the credits, and Back closes them`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await footerLink(page).click();
    await expect(credits(page)).toBeVisible();
    await expect(credits(page).getByRole("heading", { name: "3D cars" })).toBeVisible();

    await page.goBack();
    await expect(credits(page)).toBeHidden();
    await expect(card(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "View credits" })).toBeFocused();
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe("/chat");
  });
}

test("the address opens the credits, and a reload does not open them again", async ({ page }) => {
  await page.goto("/#credits");
  await expect(credits(page)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "What do you need help with?" })).toBeVisible();
  await expect(credits(page)).toHaveCount(0);
});

test("the keyboard opens the credits, reads them to the end, and closes them", async ({
  page,
  browserName,
}) => {
  // Safari's Tab goes past links unless a person turns that on, and Alt with Tab reaches them.
  const next = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await footerLink(page).focus();
  await page.keyboard.press("Enter");
  await expect(credits(page)).toBeVisible();
  const links = credits(page).getByRole("link");
  // Close, the part that scrolls, and then each link in turn.
  const most = (await links.count()) + 5;
  for (let i = 0; i < most; i++) {
    if (await links.last().evaluate((link) => link === document.activeElement)) break;
    await page.keyboard.press(next);
  }
  await expect(links.last()).toBeFocused();
  await expect(links.last()).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(credits(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "View credits" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(credits(page)).toBeVisible();
});

test("a typed question opens the credits with no call to the assistant", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/assistant|audit/.test(request.url())) asked.push(request.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const box = page.getByRole("textbox", { name: /number plate$/ });
  await box.fill("Who made the car pictures?");
  await box.press("Enter");
  await expect(credits(page)).toBeVisible();
  await credits(page).getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("chat-turn")).toContainText("Who made the car pictures?");
  expect(asked).toEqual([]);
});

test("the site serves the licence texts that the credits link to", async ({ page }) => {
  await page.goto("/#credits");
  for (const name of ["SIL Open Font License 1.1", "ISC licence", "MIT licence"]) {
    const link = credits(page).getByRole("link", { name }).first();
    await expect(link).toHaveAttribute("href", "/licences.txt");
  }
  const answer = await page.request.get("/licences.txt");
  expect(answer.status()).toBe(200);
  expect(answer.headers()["content-type"]).toContain("text/plain");
  const text = await answer.text();
  expect(text).toContain("SIL OPEN FONT LICENSE");
  expect(text).toContain("Lucide Icons and Contributors");
  expect(text).toContain("Cole Bemis");
});

for (const [address, title, opens] of [
  ["/#credits", "Credits", null],
  ["/#rights", "Your rights", "Answer four questions"],
] as const) {
  test(`a window's bar keeps the words of "${title}" whole with very large text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(address);
    if (opens) await page.getByRole("button", { name: opens }).click();
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog).toBeVisible();
    for (const size of ["100%", "200%"]) {
      await largeText(page, size);
      const split = await dialog.getByRole("heading", { name: title }).evaluate((heading) => {
        const text = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT).nextNode()!;
        return [...text.nodeValue!.matchAll(/\S+/g)]
          .filter(({ 0: word, index }) => {
            const range = document.createRange();
            range.setStart(text, index);
            range.setEnd(text, index + word.length);
            return new Set([...range.getClientRects()].map(({ top }) => top)).size > 1;
          })
          .map(([word]) => word);
      });
      expect(split, size).toEqual([]);
      const close = dialog.getByRole("button", { name: "Close" });
      await expect(close).toHaveText("Close");
      await expect(close).toBeInViewport({ ratio: 1 });
      expect(await tooWide(page), size).toEqual([]);
    }
  });
}

for (const width of [360, 768, 1440]) {
  test(`the credits fit, are easy to press and are accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/#credits");
    await expect(credits(page)).toBeVisible();
    for (const size of ["200%", "100%"]) {
      await largeText(page, size);
      expect(await tooWide(page), size).toEqual([]);
    }
    const small = await credits(page)
      .locator("a, button")
      .evaluateAll((all) =>
        all.filter((one) => one.getBoundingClientRect().height < 44).map((one) => one.textContent),
      );
    expect(small).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.length }))).toEqual([]);

    await credits(page).getByRole("button", { name: "Close" }).click();
    await largeText(page, "200%");
    expect(await tooWide(page)).toEqual([]);
    await largeText(page, "100%");
    const closed = await new AxeBuilder({ page }).analyze();
    expect(closed.violations.map(({ id }) => id)).toEqual([]);
  });
}

test("on a wide screen the footer keeps its links beside its words", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/privacy");
  const words = (await page
    .getByRole("contentinfo")
    .getByText(/^Kerbscope is independent/)
    .boundingBox())!;
  const link = (await footerLink(page).boundingBox())!;
  expect(link.y).toBeLessThan(words.y + words.height);
  expect(link.x).toBeGreaterThan(words.x + words.width);
});

test("the credits look right", async ({ page }) => {
  await page.goto("/#credits");
  await expect(credits(page)).toBeVisible();
  // Tall enough to show every credit in one picture.
  const hidden = await credits(page)
    .locator("[data-scroller]")
    .evaluate((scroller) => scroller.scrollHeight - scroller.clientHeight);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: height + hidden });
  await expect(credits(page)).toHaveScreenshot("credits-window.png", { maxDiffPixelRatio: 0.01 });
  await credits(page).getByRole("button", { name: "Close" }).click();
  await expect(card(page)).toHaveScreenshot("credits-card.png", { maxDiffPixelRatio: 0.01 });
});
