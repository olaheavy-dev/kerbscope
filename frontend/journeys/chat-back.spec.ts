import { expect, test } from "@playwright/test";

import { check } from "./sample-car";

// Back and Forward with a made-up car and the real server: nothing is asked twice (#526).
test("Back shows home and Forward shows the car again", async ({ page }) => {
  await expect(await check(page, "YP17 KRI")).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/v1/")) calls.push(request.url());
  });
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "What do you need help with?" }),
  ).toBeVisible();
  await page.goForward();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  expect(calls).toEqual([]);
  expect(page.url()).not.toMatch(/YP17/i);
});
