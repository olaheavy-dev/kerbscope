import type { Page } from "@playwright/test";

/** A window as tall as the page, so the bars that stay on the screen lie across nothing in a picture (#447). */
export async function wholeWindow(page: Page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: page.viewportSize()!.width, height });
}
