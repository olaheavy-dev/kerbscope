import { expect, test } from "@playwright/test";

import { check } from "./sample-car";

// One chat about two made-up cars (#63, #283). The journeys run with the AI off, so nothing can say what "that" means,
// and the four topics show, as before. What is tested here: the page sends the earlier questions about the car that is
// open, and none from before another car, the real server takes them, and each answer is about its own car. A follow-up that the
// AI understands is tested on the whole server, in `ChatMemoryApiTests`.
test("a chat about two cars keeps each car's questions and facts apart", async ({ page }) => {
  const asked: { message: string; history?: { question: string }[] }[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/assistant/stream")) asked.push(request.postDataJSON());
  });
  // The tester's words for each car's fault. "Brake disc" alone is also in the title of one of our guides.
  const newest = page.getByTestId("chat-turn").last();
  const ask = async (words: string) => {
    await page.getByLabel(/^Ask about this car/).fill(words);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await newest.getByRole("button", { name: "Car history and MOT" }).click();
    await expect(newest.getByRole("article", { name: "Answer" })).toBeVisible();
    return newest;
  };
  const changeTo = async (plate: string) => {
    await page.getByRole("button", { name: "Change car" }).click();
    await page.getByLabel(/number plate$/).fill(plate);
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(newest.getByRole("article", { name: `Result for ${plate}` })).toBeVisible();
  };
  const typed = (words: string) =>
    asked.find(({ message }) => message === words)?.history?.map(({ question }) => question);

  await expect(await check(page, "YP17 KRI")).toBeVisible();
  await expect(await ask("Is there anything wrong with it?")).toContainText(/pitted or scored/i);
  await ask("and is that dangerous?");

  await changeTo("MK15 CLI");
  const second = await ask("what about this one?");
  await expect(second).toContainText(/sill corroded/i);
  await expect(second).not.toContainText(/pitted or scored|YP17/i);

  await changeTo("YP17 KRI");
  const first = await ask("so is that expensive to fix?");
  await expect(first).toContainText(/pitted or scored/i);
  await expect(first).not.toContainText(/sill|MK15/i);

  expect(typed("Is there anything wrong with it?")).toBeUndefined();
  expect(typed("and is that dangerous?")).toEqual(["Is there anything wrong with it?"]);
  expect(typed("what about this one?")).toBeUndefined();
  // The other car came between, so "that" goes on from nothing (#590).
  expect(typed("so is that expensive to fix?")).toBeUndefined();

  // Only the open page remembers the chat.
  expect(page.url()).not.toContain("wrong");
  const kept = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  );
  expect(kept).not.toContain("wrong");
  await page.reload();
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
});
