import { expect, type Page, test } from "@playwright/test";

// Made-up agreements: examples 1 and 3 of docs/design-review/2026-review/finance/NOTES.md. The figures come from the
// real API.

const inWindow = (page: Page) => page.getByRole("dialog", { name: "Check a finance offer" });

async function type(page: Page, typed: Record<string, string>) {
  for (const [label, value] of Object.entries(typed))
    await inWindow(page).getByLabel(label, { exact: true }).fill(value);
}

test("from the button on the home page, a driver checks a PCP offer, and then what they may owe after missed payments", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/assistant/")) asked.push(request.url());
  });
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByRole("button", { name: "Finance offer" }).click();
  const card = page.getByRole("article", { name: "Finance check" });
  await card.getByRole("button", { name: "Type in the figures" }).click();

  await type(page, {
    Deposit: "2,000",
    "Dealer contribution (optional)": "£500",
    "Monthly payment": "295",
    "Number of monthly payments": "48",
    "Final balloon payment": "6 500",
    "Fee at the end (optional)": "10",
    "Cash price of the car": "18,000",
    "Total amount payable": "23,170",
    APR: "11.9%",
  });
  const press = () => inWindow(page).getByRole("button", { name: "Check these figures" }).click();
  await press();

  const details = inWindow(page).locator('[data-part="result"]');
  await expect(details.getByRole("row", { name: "Total £23,170" })).toBeVisible();
  await expect(details).toContainText("£22,670 from you and £500 from the dealer.");
  await expect(details).toContainText("The total is £5,170 above the car's cash price of £18,000.");
  await expect(details).toContainText("The offer says 11.9% APR.");
  await expect(details).toContainText("Same as the total on your agreement");
  await expect(details).toContainText("Halfway£11,585");
  await expect(details).toContainText("You reach it with payment 31 of 48.");
  await expect(details).toContainText("£16,660");

  await inWindow(page).getByRole("button", { name: "Close" }).click();
  await expect(card).toContainText("£23,170 total amount payable");
  await expect(card).toContainText("£11,585");
  await expect(card).toContainText("Reached with payment 31 of 48");

  // More payments than the agreement has: the API names the field.
  await card.getByRole("button", { name: "Change the figures" }).click();
  await type(page, { "Monthly payments made": "58", "Monthly payments missed": "2" });
  await press();
  const missed = inWindow(page).getByLabel("Monthly payments missed");
  await expect(missed).toBeFocused();
  await expect(missed).toHaveAccessibleDescription(
    "Payments made and missed come to 60, but the agreement has 48.",
  );

  await type(page, { "Monthly payments made": "22" });
  await press();
  await expect(details).toContainText("If you end it now, you may owe £2,595");
  await expect(details).toContainText("2 missed payments, still due£590");
  await expect(details).toContainText("To reach the halfway point£2,005");
  await inWindow(page).getByRole("button", { name: "Close" }).click();
  await expect(card).toContainText("If you end it now, you may owe £2,595");

  expect(asked).toEqual([]);
  expect(page.url()).not.toMatch(/2,?000|295/);
});

// With the AI off nothing can tell that this is a hello, so the page shows the four topics (#288). The same button in
// the reply to a hello is tested in e2e/scope.spec.ts.
test("after a hello, a driver opens the finance check and sees the agreement as a road", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("hello");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("group", { name: "What do you need help with?" })).toBeVisible();
  await page.getByRole("button", { name: "Finance offer" }).click();
  const card = page.getByRole("article", { name: "Finance check" });
  await expect(card.locator("[data-drawing]")).toBeVisible();
  await card.getByRole("button", { name: "Type in the figures" }).click();

  await type(page, {
    Deposit: "1,500",
    "Monthly payment": "315",
    "Number of monthly payments": "48",
    "Final balloon payment": "0",
    "Fee at the end (optional)": "10",
    "Monthly payments made": "48",
  });
  await inWindow(page).getByRole("button", { name: "Check these figures" }).click();
  await expect(
    inWindow(page).locator('[data-part="result"]').getByRole("row", { name: "Total £16,630" }),
  ).toBeVisible();
  await inWindow(page).getByRole("button", { name: "Close" }).click();

  await expect(card).toContainText("£16,630 total amount payable");
  await expect(card.locator("[data-drawing]")).toHaveCount(0);
  const road = card.locator("[data-road]");
  await expect(road).toBeVisible();
  // A deposit and monthly payments. The fee of £10 is too short for a sign.
  await expect(road.locator("[data-sign]")).toHaveCount(2);
  const parts = await road
    .locator("[data-stretch]")
    .evaluateAll((all) => all.map((part) => part.getBoundingClientRect().width));
  expect(parts).toHaveLength(3);
  expect(parts[1]! / parts[0]!).toBeCloseTo(15120 / 1500, 0);
});
