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
  // The drop in the mileage is the most serious thing, so it comes before the MOT.
  const checks = cars.getByRole("heading", { level: 3 });
  await expect(checks.first()).toHaveText("Mileage");
  await expect(cars.getByRole("region", { name: "Mileage" })).toContainText("Problem found");
  await expect(cars.getByRole("region", { name: "Failed test" })).toContainText("sill corroded");
  await expect(cars).toContainText("Both are taxed.");
  await expect(cars).toContainText("Why did the mileage go down between two MOT tests?");
  await expect(cars).toContainText("Money owed, theft and write-offs, for both cars.");
  expect(page.url()).not.toMatch(/YP17|MK15/i);
});
