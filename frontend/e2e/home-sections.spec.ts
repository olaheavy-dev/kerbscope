import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// The two sections under the example (#527). The journey is in journeys/features.spec.ts.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

const how = (page: Page) => page.getByRole("heading", { name: "How answers are made" });
const price = (page: Page) => page.getByRole("heading", { name: "Kerbscope is free" });
const setText = (page: Page, size: string) =>
  page.evaluate((fontSize) => (document.documentElement.style.fontSize = fontSize), size);

test("the old address of the prices goes to them for good", async ({ page, request }) => {
  const answer = await request.get("/pricing", { maxRedirects: 0 });
  expect(answer.status()).toBe(308);
  expect(answer.headers().location).toBe("/#pricing");
  await page.goto("/pricing");
  await expect(page).toHaveURL(/\/#pricing$/);
  await expect(price(page)).toBeInViewport({ ratio: 1 });
  await page.waitForLoadState("networkidle");
  await expect(price(page)).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
});

test("both sections fit at every width, with large text too", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const size of ["100%", "200%"]) {
    await setText(page, size);
    for (const width of [320, 390, 639, 640, 768, 1023, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const tooWide = await page
        .locator("section", { has: page.locator("h2") })
        .locator("*")
        .evaluateAll((all) =>
          all
            .filter((one) => one.getBoundingClientRect().right > document.body.clientWidth + 1)
            .map((one) => one.textContent),
        );
      expect(tooWide, `${width} px, text ${size}`).toEqual([]);
    }
  }
});

for (const size of ["100%", "200%"])
  test(`both sections can be read by everybody, with text at ${size}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await setText(page, size);
    await expect(how(page)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include("main").analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });

test("in forced colours, the marks of the list can still be seen", async ({
  page,
  browserName,
}) => {
  test.skip(browserName === "webkit", "Playwright cannot set forced colours in WebKit.");
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  const [mark, paper] = await page
    .getByRole("list", { name: "What you get" })
    .locator("svg")
    .first()
    .evaluate((svg) => [
      getComputedStyle(svg).color,
      getComputedStyle(document.body).backgroundColor,
    ]);
  expect(mark).not.toBe(paper);
});

test("the picture of the price waits until the person comes near it", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("pricing-hero")) asked.push(request.url());
  });
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
  await price(page).scrollIntoViewIfNeeded();
  await expect.poll(() => asked.length).toBeGreaterThan(0);
});

test("both sections go when a chat starts", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(how(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Garage quote", exact: true }).click();
  await expect(page.getByTestId("chat-turn")).toHaveCount(1);
  await expect(how(page)).toHaveCount(0);
  await expect(price(page)).toHaveCount(0);
});
