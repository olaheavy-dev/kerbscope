import { expect, type Page, test } from "@playwright/test";

import { send, startApi, startWeb } from "../own-servers";
import { startAi } from "../stand-in-ai";

// "Is that dangerous?" after a fault code (#590), with the real web server and API. The usual API runs with the AI off,
// so this starts a copy that has a stand-in for the AI. It only chooses which earlier question "that" is about, as the
// real one does. No answer is prepared, and nothing is paid.
let ai: Awaited<ReturnType<typeof startAi>>;
let api: Awaited<ReturnType<typeof startApi>>;
let web: Awaited<ReturnType<typeof startWeb>>;

test.beforeEach(async ({ page }) => {
  ai = await startAi();
  api = await startApi({ Llm__ApiKey: "test-value", Llm__BaseUrl: ai.url });
  web = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}` });
  await expect
    .poll(() => send(api.port, "/health/live").catch(() => 0), { timeout: 30_000 })
    .toBe(200);
  await expect.poll(() => send(web.port, "/").catch(() => 0)).toBe(200);
  await page.goto(`http://127.0.0.1:${web.port}`);
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
});

test.afterEach(() => {
  web.stop();
  api.stop();
  ai.stop();
});

/** Asks one question after another in the open page. */
function asker(page: Page) {
  const answers = page.getByRole("article", { name: "Answer" });
  const newest = answers.last();
  const ask = async (words: string, count: number) => {
    await page.getByRole("textbox", { name: /number plate$|^Ask about this car/ }).fill(words);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(answers).toHaveCount(count);
  };
  return { ask, newest };
}

test("a question about a fault code and then 'is that dangerous?'", async ({ page }) => {
  const { ask, newest } = asker(page);

  await ask("My reader says P0420. What is it?", 1);
  await expect(newest).toContainText("Catalyst System Efficiency Below Threshold (Bank 1).");
  await expect(newest).not.toContainText("About your earlier question");

  // "Dangerous" is also in our guide about brakes, which must not show.
  await ask("is that dangerous?", 2);
  await expect(newest.getByRole("region", { name: "About your earlier question" })).toContainText(
    "“My reader says P0420. What is it?”Fault code P0420Catalyst System Efficiency Below Threshold (Bank 1).",
  );
  await expect(newest).toContainText(
    "Kerbscope could not find a checked answer to your new question.",
  );
  await expect(newest).not.toContainText(/brake/i);

  // A question with an answer of its own keeps it, and the code waits in a closed row.
  await ask("would that brake disc fail?", 3);
  await expect(newest).toContainText("MOT 1.1.14");
  const row = newest.getByRole("group").filter({ hasText: "About your earlier question" });
  await expect(row.getByText("Fault code P0420")).toBeHidden();
  await row.getByText("About your earlier question").click();
  await expect(row.getByText("Fault code P0420")).toBeVisible();

  // The stand-in was asked, so the choice did not come from the four topics.
  expect(ai.asked.length).toBeGreaterThan(2);
});

// The page asks which car the second question is about, so nothing goes to the server as the one before the third.
test("another question between the two ends the earlier subject", async ({ page }) => {
  const { ask, newest } = asker(page);
  const turns = page.getByTestId("chat-turn");

  await ask("how worn can brake discs get", 1);
  await expect(newest).toContainText("MOT 1.1.14");
  await page.getByRole("textbox", { name: /number plate$/ }).fill("my pedal goes to the floor");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(turns.last()).toContainText("Which car is it?");
  await page.getByRole("textbox", { name: /number plate$/ }).fill("is that dangerous?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(turns).toHaveCount(3);
  await expect(turns.last().getByRole("article").first()).toBeVisible();
  await expect(turns.last()).not.toContainText("About your earlier question");
  expect(ai.asked.at(-1)).not.toContain("<earlier>");
});

test("a lump in a tyre and then 'is that dangerous?', with a car open", async ({ page }) => {
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  const { ask, newest } = asker(page);

  await ask("theres a lump in the side of my tyre", 1);
  await ask("is that dangerous?", 2);

  // The rule about the lump comes before the records of the car, and has the word that answers.
  const block = newest.getByRole("region", { name: "About your earlier question" });
  await expect(block).toContainText(
    "“theres a lump in the side of my tyre”Lumps, bulges and tears",
  );
  await expect(block).toContainText("is Dangerous if the tyre is coming apart");
  await expect(newest).toContainText(/About your earlier question.*front brake disc worn/s);
  // Nobody asked for the mileage, and it is no warning.
  const records = newest.getByRole("list", { name: "What the records say" });
  await expect(records.getByText("front brake disc worn")).toBeVisible();
  await expect(records).not.toContainText(/mileage/i);
  await expect(newest).not.toContainText("Kerbscope could not find a checked answer");
});
