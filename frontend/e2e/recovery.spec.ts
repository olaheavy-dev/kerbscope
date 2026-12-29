import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const STATES = [
  {
    name: "a wrong address",
    path: "/nothing-here",
    title: "We could not find that page",
  },
];

for (const { name, path, title } of STATES) {
  test(`${name}: says what happened, and fits a small phone with large text`, async ({ page }) => {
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
      // A page can cut off what is too wide, so its own width says nothing.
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

test("while a car loads, nothing moves when less motion is on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  // Never answers, so the chat stays in this state.
  await page.route("**/api/v1/vehicles/audit", () => {});
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const waiting = page.getByTestId("car-waiting");
  await expect(waiting).toContainText("Checking this car's records");
  const moving = await waiting
    .locator("[class*='animate-']")
    .evaluateAll((all) =>
      all.map((shape) => getComputedStyle(shape).animationName).filter((name) => name !== "none"),
    );
  expect(moving).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});
