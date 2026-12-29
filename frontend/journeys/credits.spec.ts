import { expect, test } from "@playwright/test";

import { check } from "./sample-car";

test("a person with a checked car asks who made the pictures, and goes on with the car", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/assistant/")) asked.push(request.url());
  });
  const result = await check(page, "YP17 KRI");
  await expect(result).toBeVisible();

  await page.getByLabel(/^Ask about/).fill("Who made the 3D cars?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const credits = page.getByRole("dialog", { name: "Credits" });
  // The car pictures come from the same 3D car, so their credits name it too.
  const hatchback = credits
    .getByRole("region", { name: "3D cars" })
    .getByRole("link", { name: "“Hot Hatchback” by vinish.dev" });
  await expect(hatchback).toBeVisible();
  await expect(hatchback).toHaveAttribute(
    "href",
    "https://vinish.dev/free-3d-models/realistic-cars",
  );
  await expect(credits.getByRole("link", { name: "CC BY 4.0" }).first()).toBeVisible();
  expect(asked).toEqual([]);

  // Back leaves the credits, and the conversation is still about the car.
  await page.goBack();
  await expect(credits).toBeHidden();
  await expect(page.getByLabel("Ask about this car, or type another number plate")).toBeVisible();
  await expect(result).toBeVisible();

  // The link at the end of the page opens them again, in one card.
  await page.getByRole("contentinfo").getByRole("link", { name: "Credits" }).click();
  await expect(credits).toBeVisible();
  await credits.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("article", { name: "Credits" })).toHaveCount(1);
  await expect(result).toBeVisible();
});
