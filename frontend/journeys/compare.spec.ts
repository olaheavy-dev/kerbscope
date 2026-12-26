import { expect, test } from "@playwright/test";

test("two sample cars, compared in the chat", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await page.getByRole("button", { name: "Compare with another car" }).click();
  await page.getByRole("button", { name: "Compare with MK15 CLI" }).click();

  const cars = page.getByRole("article", { name: "Fiesta Zetec and Corsa compared" });
  // One line for each car, with the most serious first.
  await expect(cars.getByRole("listitem")).toHaveText([
    "The mileage of the Corsa went down between two MOTs. The Corsa failed a test before it passed.",
    "The last MOT noted 2 things to ask about on the Fiesta Zetec. We found nothing that serious on the Fiesta Zetec.",
  ]);
  await cars.getByRole("button", { name: "View details" }).click();
  const details = page.getByRole("dialog", { name: "Fiesta Zetec and Corsa" });
  await expect(details.getByRole("region", { name: "2017 Ford Fiesta Zetec" })).toContainText(
    "Worth a look, but ask about 2 things from the last MOT",
  );
  await expect(details.getByRole("region", { name: /Vauxhall Corsa/ })).toContainText("mileage");
  // The drop in the mileage is the most serious thing, so it comes before the MOT.
  await expect(details.locator("[data-check]").first()).toContainText("Mileage");
  await expect(details.locator('[data-check="Mileage"]')).toContainText("Problem found");
  await expect(details.locator('[data-check="Failed test"]')).toContainText("sill corroded");
  await expect(details).toContainText("Both are taxed.");
  await expect(details).toContainText("Why did the mileage go down between two MOT tests?");
  await expect(details).toContainText("Money owed, theft and write-offs, for both cars.");
  await page.goBack();
  await expect(details).toBeHidden();
  await expect(cars).toBeVisible();
  expect(page.url()).not.toMatch(/YP17|MK15/i);
});

test("two number plates in one message, and one of them is wrong at first", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/^Ask a question/).fill("Which is better, YP17 KRI or AB12 CDE?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("alert").first()).toContainText("not one of them");
  await page.getByLabel("Second car's number plate").fill("LD21 VWI");
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    page.getByRole("article", { name: "Fiesta Zetec and Golf Life compared" }),
  ).toContainText("The Golf Life is 4 years newer");
});

test("two sample cars with no big problem: age, miles and the last MOT", async ({ page }) => {
  // The old address of the comparison leads to the chat.
  await page.goto("/compare");
  await page.getByLabel(/^Ask a question/).fill("Compare two cars");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page.getByRole("button", { name: "Use YP17 KRI" }).click();
  await page.getByRole("button", { name: "Use LD21 VWI" }).click();
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(
    page.getByRole("article", { name: "Fiesta Zetec and Golf Life compared" }),
  ).toContainText(
    "The Golf Life is 4 years newer and has 27,230 fewer miles on record. The last MOT noted 2 things to ask about on the Fiesta Zetec, and none on the Golf Life.",
  );
});
