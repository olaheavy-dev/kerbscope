import { expect, test } from "@playwright/test";

test("a wrong address leads to the home page, where a car can be checked", async ({ page }) => {
  const answer = await page.goto("/cars/nothing-here");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not find that page");

  await page.getByRole("link", { name: "Check a car on the home page" }).click();
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
});
