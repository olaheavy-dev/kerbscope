import { expect, test } from "@playwright/test";

// The first guide (#292) ends with a link to the home page. A person reads the guide, types a made-up plate in the chat,
// and the real API answers there. The Ford Fiesta YP17 KRI has an advisory about its brake disc.
test("a person reads the guide, goes on to the home page and gets the answer for a car", async ({
  page,
}) => {
  const addresses: string[] = [];
  page.on("request", (request) => addresses.push(request.url()));

  await page.goto("/guides");
  await page.getByRole("link", { name: "What each MOT result means" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What each MOT result means");
  await expect(page.getByRole("region", { name: "The four levels" })).toContainText("Advisory");

  await page.getByRole("main").getByRole("link", { name: "Check a car" }).click();
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();

  const result = page.getByRole("article", { name: "Result for YP17 KRI" });
  await expect(result).toBeInViewport();
  await expect(result).toContainText("Ford Fiesta");
  // The guide promises the tester's own words for each fault.
  await result.getByRole("button", { name: /^View details/ }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "worn, pitted or scored, but not seriously weakened",
  );

  expect(new URL(page.url()).pathname).toBe("/");
  expect(addresses.filter((address) => /yp17/i.test(address))).toEqual([]);
});
