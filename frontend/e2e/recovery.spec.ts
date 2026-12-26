import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const answer = (page: Page, status: number, json: unknown) =>
  page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ status, json }));

const STATES = [
  {
    name: "a wrong address",
    path: "/nothing-here",
    prepare: async () => {},
    title: "We could not find that page",
  },
  {
    name: "a plate that nobody has",
    path: "/cases/ZZ99ZZZ",
    prepare: (page: Page) => answer(page, 404, { error: "We could not find that number plate." }),
    title: "We could not check ZZ99ZZZ",
  },
  {
    name: "records that do not arrive",
    path: "/cases/YP17KRI",
    prepare: (page: Page) => answer(page, 502, { title: "Bad Gateway" }),
    title: "We could not check YP17KRI",
  },
];

for (const { name, path, prepare, title } of STATES) {
  test(`${name}: says what happened, and fits a small phone with large text`, async ({ page }) => {
    await prepare(page);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("Bad Gateway")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      // The car page cuts off what is too wide, so the page's own width says nothing.
      const tooWide = await page
        .locator("main *")
        .evaluateAll((all) =>
          all
            .filter((element) => element.getBoundingClientRect().right > window.innerWidth)
            .map((element) => element.textContent),
        );
      expect(tooWide, `at ${size}`).toEqual([]);
    }
  });
}

test("while a car loads, still shapes hold its place when less motion is on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Never answers, so the page stays in this state.
  await page.route("**/api/v1/vehicles/audit", () => {});
  await page.goto("/cases/YP17KRI");
  const loading = page.getByRole("region", { name: "Loading car check" });
  await expect(loading).toContainText("Getting the DVLA and MOT records for YP17KRI");
  const shapes = loading.locator(".animate-pulse");
  await expect(shapes).toHaveCount(5);
  const moving = await shapes.evaluateAll((all) =>
    all.map((shape) => getComputedStyle(shape).animationName).filter((name) => name !== "none"),
  );
  expect(moving).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});
