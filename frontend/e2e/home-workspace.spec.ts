import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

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

test("Idle Home switches to light theme cleanly with WCAG AA contrast and submits a UK registration", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  await page.getByLabel("UK vehicle registration").fill("YD25 GRV");
  await page.getByRole("button", { name: "Start vehicle check" }).click();
  await expect(page.getByRole("status")).toContainText("Queued YD25GRV");

  await page.emulateMedia({ reducedMotion: "reduce" });
  const themeToggle = page.getByRole("button", { name: "Switch to light theme" }).first();
  await themeToggle.click();
  const dataTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(dataTheme).toBe("light");
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 247, 249)");

  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length }))).toEqual([]);
});
