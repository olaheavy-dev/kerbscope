import { expect, test } from "@playwright/test";

test("Idle Home has no horizontal overflow and 44px minimum interactive targets", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  const smallTargets = await page.evaluate(() => {
    const interactive = Array.from(document.querySelectorAll("button, a, input"));
    return interactive
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.height < 44;
      })
      .map((el) => ({
        tag: el.tagName,
        label: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
        height: Math.round(el.getBoundingClientRect().height),
      }));
  });

  expect(smallTargets).toEqual([]);
});

test("Idle Home switches theme and submits a UK registration", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.getByLabel("UK vehicle registration").fill("YD25 GRV");
  await page.getByRole("button", { name: "Start vehicle check" }).click();
  await expect(page.getByRole("status")).toContainText("Queued YD25GRV");

  const themeToggle = page.getByRole("button", { name: /Switch to (light|dark) theme/i }).first();
  await themeToggle.click();
  const dataTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(["light", "dark"]).toContain(dataTheme);
});
