import { expect, test } from "@playwright/test";
import { contrast, TEXT } from "../src/styles/contrast";

// Only solid colours are supported. If the design changes, fail rather than guess.
function hex(rgb: string) {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
  if (!match) throw new Error(`Expected a solid colour, got ${rgb}`);
  return (
    "#" +
    match
      .slice(1)
      .map((value) => Number(value).toString(16).padStart(2, "0"))
      .join("")
  );
}

test("the home heading has readable contrast", async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.goto("/");
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toBeVisible();
  const { ink, paper } = await heading.evaluate((element) => {
    const ink = getComputedStyle(element).color;
    let paper = "";
    for (let node: Element | null = element; node; node = node.parentElement) {
      const css = getComputedStyle(node);
      if (css.opacity !== "1") throw new Error("The heading or its container is translucent");
      if (paper) continue;
      if (css.backgroundImage !== "none") throw new Error("An image sits behind the heading");
      if (css.backgroundColor !== "rgba(0, 0, 0, 0)") paper = css.backgroundColor;
    }
    return { ink, paper };
  });
  expect(contrast(hex(ink), hex(paper)), `${ink} on ${paper}`).toBeGreaterThanOrEqual(TEXT);
});
