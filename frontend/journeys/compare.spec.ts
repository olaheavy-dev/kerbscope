import { expect, test } from "@playwright/test";

test("two sample cars, from the chat to the page with both", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await page.getByRole("button", { name: "Compare with another car" }).click();
  await page.getByRole("button", { name: "Compare with MK15 CLI" }).click();

  const cars = page.getByRole("article", { name: "Two cars side by side" });
  await expect(cars.getByRole("region", { name: "2017 Ford Fiesta Zetec" })).toContainText(
    "Worth a look, but ask about 2 things from the last MOT",
  );
  await expect(cars.getByRole("region", { name: /Vauxhall Corsa/ })).toContainText("mileage");
  await expect(page.getByRole("region", { name: "How they differ" })).toContainText(
    "The mileage of the Corsa went down between two MOTs. The Corsa failed a test before it passed. The last MOT noted 2 things to ask about on the Fiesta Zetec. We found nothing that serious on the Fiesta Zetec.",
  );
  // The drop in the mileage is the most serious thing, so it comes before the MOT.
  await expect(cars.locator("[data-check]").first()).toContainText("Mileage");
  await expect(cars.locator('[data-check="Mileage"]')).toContainText("Problem found");
  await expect(cars.locator('[data-check="Failed test"]')).toContainText("sill corroded");
  await expect(cars).toContainText("Both are taxed.");
  await expect(cars).toContainText("Why did the mileage go down between two MOT tests?");
  await expect(cars).toContainText("Money owed, theft and write-offs, for both cars.");
  expect(page.url()).not.toMatch(/YP17|MK15/i);
});

test("two sample cars with no big problem: age, miles and the last MOT", async ({ page }) => {
  await page.goto("/compare");
  await page.getByRole("button", { name: "Use YP17 KRI" }).click();
  await page.getByRole("button", { name: "Use LD21 VWI" }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.getByRole("region", { name: "How they differ" })).toContainText(
    "The Golf Life is 4 years newer and has 27,230 fewer miles on record. The last MOT noted 2 things to ask about on the Fiesta Zetec, and none on the Golf Life.",
  );
});
