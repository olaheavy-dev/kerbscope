import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

// "Talk to a person" (#286) with the made-up car LD21 VWI, from its records to a rights answer.

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function checkGolf(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try LD21 VWI" }).click();
  const card = page.getByRole("article", { name: "Result for LD21 VWI" });
  await expect(card).toBeVisible();
  return card;
}

/** Tap areas of 44 px, WCAG 2.2 AA and no sideways scroll. */
async function expectUsable(page: Page, panel: Locator) {
  for (const target of await panel.locator("a, label, summary").all()) {
    expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
  }
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test("under a car, help with a wrong record waits to be opened, and asks the nation", async ({
  page,
}) => {
  const card = await checkGolf(page);
  const help = card.locator("details", { hasText: "Is a record wrong?" });
  await expect(help.getByRole("link")).toHaveCount(0);

  // Everything here works from the keyboard.
  await help.locator("summary").press("Enter");
  const nations = help.getByRole("group", { name: "Choose where you live." });
  await expect(nations.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(help.getByRole("link")).toHaveCount(1);

  await nations.getByRole("radio", { name: "England" }).press("Space");
  await expect(help.getByRole("link")).toHaveCount(4);
  await nations.getByRole("radio", { name: "England" }).press("ArrowRight");
  await expect(nations.getByRole("radio", { name: "Wales" })).toBeChecked();

  await nations.getByRole("radio", { name: "Northern Ireland" }).check();
  await expect(help).toContainText("You have 14 days to appeal.");
  await expect(help).not.toContainText("appeal to DVSA");
  await expect(help.getByRole("link", { name: "nidirect", exact: true })).toHaveAttribute(
    "href",
    "https://www.nidirect.gov.uk/articles/after-mot-vehicle-test",
  );
  await expectUsable(page, help);
  expect(page.url()).not.toMatch(/ireland|LD21/i);
});

test("after a rights answer, a person is offered for the nation that the buyer chooses", async ({
  page,
}) => {
  await checkGolf(page);
  await page.getByRole("button", { name: "My rights" }).click();
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const questions = page.getByRole("dialog");
  await questions.getByLabel("A dealer").check();
  const lastWeek = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  await questions.getByLabel("When did you get the car?").fill(lastWeek);
  await questions.getByLabel("When did you first notice the fault?").fill(lastWeek);
  await questions.getByLabel("PCP finance").check();
  await questions.getByRole("button", { name: "Check my rights" }).click();
  const card = page.getByRole("article", { name: "Your rights" });
  await expect(card.getByText("Who to ask")).toBeVisible();
  await page.goBack();
  await expect(questions).toBeHidden();
  const help = card.getByRole("region", { name: "Talk to a person" });
  await expect(help).toContainText("Is the car on finance?");
  await expect(help.getByRole("link")).toHaveCount(2);

  await help.getByRole("radio", { name: "Scotland" }).check();
  await expect(
    help.getByRole("link", { name: "Advice Direct Scotland", exact: true }),
  ).toHaveAttribute("href", "https://www.consumeradvice.scot/contact-us/");
  await expect(help.getByRole("link", { name: /^0808 164 6000/ })).toHaveAttribute(
    "href",
    "tel:08081646000",
  );
  await expectUsable(page, help);

  // The choice is not kept anywhere.
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    "Scotland",
  );
  expect(await page.context().cookies()).toEqual([]);
});

test("a question about something else offers no person", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/^Ask a question/).fill("best pizza in Leeds");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("group", { name: "What do you need help with?" })).toBeVisible();
  await expect(page.getByText("Talk to a person")).toHaveCount(0);
  await expect(page.getByText("Is a record wrong?")).toHaveCount(0);
});
