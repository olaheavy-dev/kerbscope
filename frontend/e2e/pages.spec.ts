import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { loadPicturesBelow } from "./late-pictures";
import { wholeWindow } from "./whole-window";

// The home page asks which made-up cars it may offer. No backend runs here, so answer for it.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

// Every page of the product, so each is checked for accessibility, CSP violations and errors in
// light, dark and mobile, and compared with its screenshot. Add each new page here (with real ids
// for dynamic routes), then make its screenshots with `make screenshots-frontend`.
const PAGES = [
  "/",
  // The two cards that an address can open in the chat.
  "/#quote",
  "/#rights",
  "/about",
  "/privacy",
  "/guides",
  "/guides/what-each-mot-result-means",
  "/guides/how-to-read-a-used-cars-mot-history",
  "/guides/what-to-check-when-you-view-a-used-car",
  "/guides/can-i-return-a-faulty-car",
  "/guides/is-my-garage-bill-right",
  "/a-page-that-does-not-exist",
];

// WCAG 2.2 A and AA, as axe tags them.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

declare global {
  interface Window {
    cspViolations: string[];
  }
}

test.beforeEach(async ({ page }) => {
  // The page compares MOT and tax dates with today, so today is fixed.
  await page.clock.setFixedTime("2026-12-24T12:00:00Z");
  // Injected by the browser's debugger, so the page's own policy doesn't block it.
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      window.cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
});

function screenshotName(path: string) {
  return path === "/" ? "home" : path.replace(/^\/#?/, "").replaceAll("/", "-");
}

for (const path of PAGES) {
  test(`${path} is accessible and runs within its CSP`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));

    // The line under the chat appears as a person reads, so its picture needs movement off.
    if (path === "/") await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    if (testInfo.project.name !== "dark") {
      await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 247, 249)");
    }

    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length }))).toEqual(
      [],
    );
    expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
    expect(errors).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    if (path === "/") await loadPicturesBelow(page);
    // These two open scrolled to their card, where a bar would lie across the words above it (#447).
    if (path.startsWith("/#")) await wholeWindow(page);
    // Compared only in Playwright's Linux image (see playwright.config.ts).
    await expect(page).toHaveScreenshot(`${screenshotName(path)}.png`, {
      fullPage: true,
    });
  });
}
