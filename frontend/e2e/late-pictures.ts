import { expect, type Page } from "@playwright/test";

/** The price picture loads when a person comes near it, so a picture of the whole page goes there first. */
export async function loadPicturesBelow(page: Page) {
  const picture = page.locator("#pricing img");
  await picture.scrollIntoViewIfNeeded();
  await expect
    .poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth))
    .toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, 0));
}
