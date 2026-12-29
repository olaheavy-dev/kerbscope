import { expect, test } from "@playwright/test";

import { bonnetOnPage } from "../e2e/paint-pixels";
import { check, openWindow } from "./sample-car";

// The real API gives the colour, and the picture takes it (#383).

const WORDS = "An illustration, not this car. The paint is close to the colour that DVLA records.";

test("a red sample car is red in the chat, in its window and on its card", async ({ page }) => {
  const result = await check(page, "NK25 ZTI");
  await expect(result).toContainText(WORDS);
  await expect(result.getByTestId("car-paint")).toBeVisible();
  const [r, g, b] = await bonnetOnPage(result.locator("figure img"), "Hatchback");
  expect(r - Math.max(g, b)).toBeGreaterThan(60);

  await result.getByRole("button", { name: "Report card" }).click();
  const report = page.getByRole("article", { name: "Report card for NK25 ZTI" });
  await expect(report).toContainText("The paint is close to the colour that DVLA records.");
  await expect(report.getByTestId("car-paint")).toBeVisible();

  await result.getByRole("button", { name: /^View details/ }).click();
  const picture = page.getByRole("dialog").getByTestId("stage-visual-hero-cutout");
  await expect(page.getByRole("dialog").getByTestId("car-paint")).toBeVisible();
  const inWindow = await bonnetOnPage(picture, "Hatchback");
  expect(inWindow[0] - Math.max(inWindow[1], inWindow[2])).toBeGreaterThan(60);
});

test("a black sample car is dark, with no blue left", async ({ page }) => {
  const window = await openWindow(page, "MK15 CLI");
  await expect(window.getByTestId("car-paint")).toBeVisible();
  const colour = await bonnetOnPage(
    window.getByTestId("stage-visual-hero-cutout"),
    "vauxhall-corsa",
  );
  expect(Math.max(...colour)).toBeLessThan(130);
  expect(Math.max(...colour) - Math.min(...colour)).toBeLessThan(30);
});
