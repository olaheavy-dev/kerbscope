import { expect, test } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";

// Limits for each visitor (#62), on the real web server and API. No proxy stands in front here, so the test
// says which address it comes from, as the proxy does on the live website. Each run has its own, so the
// other journeys, which all come from this computer, keep their own count.
const WORDS =
  "You have reached today's limit for ratings. You can rate more answers after midnight.";

const group = () => randomBytes(2).toString("hex");
const rating = () => ({
  id: randomUUID(),
  topic: "mot-history-analyst",
  factIds: [],
  isHelpful: true,
  reasons: [],
});

test("after a day's ratings, one visitor is told so, and another can still rate", async ({
  page,
}) => {
  const home = `2001:db8:${group()}:${group()}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `${home}::1` });
  const rate = (from: string) =>
    page.request.post("/api/v1/assistant/ratings", {
      // The browser's own code is dropped, so a new one each time gets nobody past the limit.
      headers: { "x-forwarded-for": from, "x-kerbscope-visitor": randomBytes(32).toString("hex") },
      data: rating(),
    });

  for (let count = 0; count < 100; count++) {
    expect((await rate(`${home}::1`)).status()).toBe(204);
  }

  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  await page.getByLabel(/number plate$/).fill("Can I rely on it?");
  await page.getByLabel(/number plate$/).press("Enter");
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  const answer = page.getByRole("article", { name: "Answer" });

  await answer.getByRole("button", { name: "Yes" }).click();
  await expect(answer.getByRole("alert")).toHaveText(WORDS);

  // The same home, whatever its address inside it, and whatever is written before the last address.
  const again = await rate(`198.51.100.9, ${home}:ffff::2`);
  expect(again.status()).toBe(429);
  expect(await again.json()).toEqual({ error: WORDS });
  expect(Number(again.headers()["retry-after"])).toBeGreaterThan(0);
  expect((await rate(`2001:db8:${group()}:${group()}::1`)).status()).toBe(204);
});
