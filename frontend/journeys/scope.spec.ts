import { expect, test } from "@playwright/test";

// The journeys run with the AI off, so nothing can tell that a question is off topic (#288). The four topics
// show instead, as they do for every typed question. The reply with the AI on is tested on the server, in
// `ScopeApiTests`, and on the page, in `e2e/scope.spec.ts`.
test("with the AI off, a question about something else gets the four topics and no facts", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();

  await page.getByLabel(/^Ask about/).fill("best pizza in Leeds");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const choices = page.getByRole("group", { name: "What do you need help with?" });
  await expect(choices.getByRole("button")).toHaveText([
    "Car history and MOT",
    "A garage quote",
    "Your rights",
    "Write a letter",
  ]);
  await expect(page.getByRole("article", { name: "Answer" })).toHaveCount(0);
});
