import { expect, test } from "@playwright/test";

for (const path of ["/pricing", "/about", "/privacy"]) {
  test(`${path} fits a small phone, with large text too`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
        for (const row of document.querySelectorAll("details")) row.open = true;
      }, size);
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

test("the privacy details open from the keyboard", async ({ page }) => {
  await page.goto("/privacy");
  const row = page.locator("summary", { hasText: "Asking a question" });
  await row.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("We cannot find every personal detail")).toBeVisible();
});
