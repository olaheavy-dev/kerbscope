import { expect, type Locator, type Page } from "@playwright/test";

/** Runs a check at our widths, with the usual text and with text of double the size. */
export async function atEachSize(page: Page, check: (at: string) => Promise<void>) {
  for (const width of [320, 360, 390, 768, 1440])
    for (const size of ["100%", "200%"]) {
      await page.setViewportSize({ width, height: 800 });
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      await check(`${width} px at ${size}`);
    }
}

export const expectNoSidewaysScroll = async (page: Page, at: string) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    at,
  ).toBeLessThanOrEqual(0);

/** Nothing of the car, or of what stands beside it, is cut off by the edge of its panel. Returns the panel's box. */
export async function expectWholeDrawing(drawing: Locator, at: string) {
  await expect(drawing, at).toHaveCount(1);
  const panel = (await drawing.boundingBox())!;
  const parts = await drawing.locator("svg:visible [data-whole]").evaluateAll((shown) =>
    shown.flatMap((group) =>
      [...group.querySelectorAll("path, circle, rect")].map((part) => {
        const { left, right, top, bottom } = part.getBoundingClientRect();
        return { left, right, top, bottom };
      }),
    ),
  );
  expect(parts.length, at).toBeGreaterThanOrEqual(4);
  for (const { left, right, top, bottom } of parts) {
    expect(left, at).toBeGreaterThanOrEqual(panel.x);
    expect(right, at).toBeLessThanOrEqual(panel.x + panel.width);
    expect(top, at).toBeGreaterThanOrEqual(panel.y);
    expect(bottom, at).toBeLessThanOrEqual(panel.y + panel.height);
  }
  return panel;
}
