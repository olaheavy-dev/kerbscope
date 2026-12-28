import { expect, type Page } from "@playwright/test";

/** Checks a made-up car in the chat, and gives back its result. */
export async function check(page: Page, plate: string) {
  await page.goto("/");
  // The notice needs an answer from the API, so the form is ready once it shows.
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  return page.getByRole("article", { name: `Result for ${plate}` });
}

/** Opens everything about the car, in the window over the chat. */
export async function openWindow(page: Page, plate: string) {
  const card = await check(page, plate);
  await card.getByRole("button", { name: /^View details/ }).click();
  return page.getByRole("dialog");
}
