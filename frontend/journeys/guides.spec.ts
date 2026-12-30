import { expect, type Page, test } from "@playwright/test";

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

  expect(new URL(page.url()).pathname).toBe("/chat");
  expect(addresses.filter((address) => /yp17/i.test(address))).toEqual([]);
});

/** From the list, as a person finds it. */
async function openGuide(page: Page, title: string) {
  await page.goto("/guides");
  await page.getByRole("link", { name: title }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}

/** The button at the end of the guide leads to the chat, and the person types the number plate there. */
async function checkCar(page: Page, plate: string) {
  await page.getByRole("article").getByRole("link", { name: "Check a car" }).click();
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
}

/** A date in the form a date field takes, some days before today. */
function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

// The Vauxhall Corsa MK15 CLI has a mileage that goes down (#293).
test("a person reads about MOT history, and sees the mileage of a car go down", async ({
  page,
}) => {
  await openGuide(page, "How to read a used car's MOT history");
  await checkCar(page, "MK15 CLI");
  const result = page.getByRole("article", { name: "Result for MK15 CLI" });
  await expect(result).toContainText("The mileage went down");
  await result.getByRole("button", { name: /^View details/ }).click();
  // The guide promises the mileage at each test.
  const mileage = page.getByRole("dialog").getByRole("region", { name: "Mileage over time" });
  await mileage.getByText(/^See all \d+ readings$/).click();
  await expect(mileage).toContainText("fewer than the reading before");
});

// The Ford Fiesta YP17 KRI has an MOT item about its brakes (#294).
test("a person reads what to check, and ticks this car's own checklist", async ({ page }) => {
  await openGuide(page, "What to check when you view a used car");
  await checkCar(page, "YP17 KRI");
  // The two presses that the guide names.
  const result = page.getByRole("article", { name: "Result for YP17 KRI" });
  await result.getByRole("button", { name: /^View details/ }).click();
  const details = page.getByRole("dialog");
  await details.getByRole("button", { name: "Checklist", exact: true }).click();
  const checklist = details.getByRole("region", { name: "Viewing checklist" });
  await expect(checklist).toBeInViewport();
  const own = checklist.getByRole("list", { name: "For this car" });
  await expect(own).toContainText("On the last MOT");
  await own.getByRole("checkbox").first().check();
  await expect(checklist.getByRole("status")).toHaveText(/^1 of \d+ done\.$/);
});

test("a person reads about a faulty car, and checks their own rights", async ({ page }) => {
  await openGuide(page, "Can I return a faulty car?");
  await page.getByRole("link", { name: "Open the rights check" }).click();
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const rights = page.getByRole("dialog");
  // The four questions that the guide names, all empty.
  await expect(rights.getByLabel("When did you get the car?")).toHaveValue("");
  await rights.getByLabel("A dealer", { exact: true }).check();
  await rights.getByLabel("When did you get the car?").fill(daysAgo(10));
  await rights.getByLabel("When did you first notice the fault?").fill(daysAgo(2));
  await rights.getByLabel("Hire purchase (HP)").check();
  await rights.getByRole("button", { name: "Check your rights" }).click();
  await expect(rights.getByText("You are here")).toBeVisible();
  await expect(rights.getByRole("button", { name: "Start the letter" })).toBeVisible();
});

test("a person reads about a garage bill, and finds the £10 of the guide's example", async ({
  page,
}) => {
  await openGuide(page, "Is my garage bill right?");
  await expect(page.getByRole("region", { name: "Check the total" })).toContainText(
    "ask the garage to explain the extra £10.00",
  );
  await page.getByRole("link", { name: "Open the quote check" }).click();
  await page.getByRole("button", { name: "Type in the quote" }).click();
  const quote = page.getByRole("dialog");
  await expect(quote.getByLabel("Price, in pounds")).toHaveValue("");
  await quote.getByLabel("What is it for? (optional)").fill("Parts");
  await quote.getByLabel("Price, in pounds").fill("120");
  await quote.getByRole("button", { name: "Add a line" }).click();
  await quote.getByLabel("What is it for? (optional)").nth(1).fill("Labour");
  await quote.getByLabel("Price, in pounds").nth(1).fill("80");
  await quote.getByLabel("VAT on the quote, in pounds (optional)").fill("40");
  await quote.getByLabel("Total on the quote, in pounds (optional)").fill("250");
  await quote.getByRole("button", { name: "Check the quote" }).click();
  await expect(
    quote.getByRole("heading", { name: "The total is £10.00 more than it should be" }),
  ).toBeVisible();
});
