import { type Page, expect, test } from "@playwright/test";

/** A date in the form a date field takes, some days before today. */
function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 10);
}

async function checkCar(page: Page, plate: string) {
  await page.goto("/");
  // The notice needs an answer from the API, so the form is ready once it shows.
  await expect(page.getByText("This demo has made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
}

/** Opens the large window of the newest quote or rights card. */
async function openTool(page: Page) {
  await page
    .getByRole("button", { name: /^(?:Type in the quote|Answer four questions)$/ })
    .last()
    .click();
  return page.getByRole("dialog");
}

const ask = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: /number plate$/ }).fill(text);
  // The button says "Check" when the words are a number plate.
  await page.getByRole("button", { name: /^(?:Ask|Check)$/ }).click();
};

test("chat: check a car, open an MOT item, choose a topic and get an answer", async ({ page }) => {
  await checkCar(page, "yp17 kri");
  const result = page.getByRole("article", { name: "Result for YP17 KRI" });
  await expect(result).toContainText("2017 Ford Fiesta");
  await expect(result).toContainText("Sample data, not a real car.");
  await result
    .getByRole("button", { name: /^What does this mean/ })
    .first()
    .click();
  const turns = page.getByTestId("chat-turn");
  await expect(turns.last()).toContainText("It is something to watch");

  await ask(page, "Is it allowed in the ULEZ?");
  await turns.last().getByRole("button", { name: "Car history and MOT" }).click();
  await expect(turns.last()).toContainText("ULEZ standard");
  await expect(turns).toHaveCount(3);
});

test("chat: a question first, then the car, and another car from the question box", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("This demo has made-up cars only.")).toBeVisible();
  await ask(page, "What did the last MOT find?");
  const turns = page.getByTestId("chat-turn");
  await turns.last().getByRole("button", { name: "Car history and MOT" }).click();
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await expect(turns.last()).toContainText("front brake disc worn, pitted or scored");

  await ask(page, "BD18 KMI");
  await expect(page.getByRole("article", { name: "Result for BD18 KMI" })).toContainText(
    "Vauxhall Astra",
  );
});

test("chat: a garage quote is checked in the conversation", async ({ page }) => {
  await checkCar(page, "YP17 KRI");
  await page.getByRole("button", { name: "Garage quote", exact: true }).click();
  const quote = await openTool(page);
  await expect(quote.getByLabel("Number plate (optional)")).toHaveValue("YP17KRI");
  await quote.getByLabel("What is it for? (optional)").fill("Front brake discs");
  await quote.getByLabel("Price, in pounds").fill("100");
  await quote.getByLabel("Total on the quote, in pounds (optional)").fill("130");
  await quote.getByRole("button", { name: "Check the sums and the MOT" }).click();
  await expect(
    quote.getByRole("heading", { name: "The total is £10.00 more than it should be" }),
  ).toBeInViewport();
  await expect(quote.getByRole("region", { name: "Your quote and the last MOT" })).toContainText(
    "Looks like an MOT item",
  );
  await quote.getByRole("button", { name: "Write the message" }).click();
  await expect(quote.getByLabel("Your message")).toHaveValue(/Can you explain the difference/);

  // The conversation is still there after another page.
  await quote.getByRole("link", { name: "See the MOT items on the car" }).click();
  await expect(page).toHaveURL(/\/cases\/YP17KRI/);
  await page.goBack();
  const card = page.getByRole("article", { name: "Garage quote" });
  await expect(card.getByRole("term").filter({ hasText: "The quote" })).toBeVisible();
  await card.getByRole("button", { name: "Message the garage" }).click();
  await expect(quote.getByLabel("Your message")).toHaveValue(/Can you explain the difference/);
});

test("chat: rights and the letter, in the conversation", async ({ page }) => {
  await checkCar(page, "BD18 KMI");
  await page.getByRole("button", { name: "My rights" }).click();
  const rights = await openTool(page);
  await rights.getByLabel("A dealer", { exact: true }).check();
  await rights.getByLabel("When did you get the car?").fill(daysAgo(10));
  await rights.getByLabel("When did you first notice the fault?").fill(daysAgo(2));
  await rights.getByLabel("Credit card").check();
  await rights.getByRole("button", { name: "Check my rights" }).click();
  await expect(rights.getByText("You are here")).toBeVisible();

  await rights.getByLabel("Return the car for a full refund").check();
  await rights.getByLabel("What is wrong with the car?").fill("The brakes grind.");
  await expect(rights.getByLabel("The car's number plate")).toHaveValue("BD18KMI");
  await rights.getByLabel("The dealer's name").fill("Sample Motors");
  await rights.getByLabel("Your name").fill("Sam Sample");
  await rights.getByRole("button", { name: "Write the letter" }).click();
  await expect(rights.getByLabel("Your letter")).toHaveValue(/Astra[\s\S]*The brakes grind/);
  const copy = rights.getByRole("button", { name: "Copy the letter" });
  await expect(copy).toBeDisabled();
  await rights.getByLabel(/^I have read this letter/).check();
  await expect(copy).toBeEnabled();
});

test("car page: a question goes on in the chat", async ({ page }) => {
  await page.goto("/cases/YP17KRI");
  await page.getByLabel("Your question about this car").fill("What does fault code P2002 mean?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  // No AI runs in these tests, so the chat asks which kind of help this is.
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  await expect(page.getByRole("article", { name: "Answer" })).toContainText(
    "Diesel Particulate Filter",
  );
});

test("car page: every sample car is offered, and another plate can be checked", async ({
  page,
}) => {
  await page.goto("/cases/BD18KMI");
  const others = page.getByRole("region", { name: "Check another car" });
  await expect(others.getByRole("link")).toHaveCount(8);
  await others.getByLabel("Another number plate").fill("ld21 vwi");
  await others.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Volkswagen Golf/);
});

test("car page: a plate that nobody has leads back to the chat", async ({ page }) => {
  await page.goto("/cases/AB12CDI");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not check AB12CDI");
  await page.getByRole("link", { name: "Check another car" }).click();
  await expect(page.getByLabel(/number plate$/)).toBeVisible();
});

test("a wrong address leads to the home page", async ({ page }) => {
  await page.goto("/car/YP17KRI");
  await page.getByRole("link", { name: "Check a car on the home page" }).click();
  await expect(page.getByLabel(/number plate$/)).toBeVisible();
});

test("chat: a plate that nobody has is explained, and stays in the box", async ({ page }) => {
  await checkCar(page, "AB12 CDI");
  await expect(page.getByText(/that number plate is not one of them/)).toBeVisible();
  await expect(page.getByLabel(/number plate$/)).toHaveValue("AB12 CDI");
});

test("car page: your rights open in the chat, and a private sale gets no letter", async ({
  page,
}) => {
  await page.goto("/cases/BD18KMI");
  await page.getByRole("button", { name: "I bought it and it has a fault" }).click();
  const rights = await openTool(page);
  await rights.getByLabel("A private seller").check();
  await rights.getByRole("button", { name: "Check my rights" }).click();
  await expect(
    rights.getByRole("heading", { name: "The dealer rules do not cover a private sale" }),
  ).toBeVisible();
  await expect(rights.getByRole("heading", { name: /^Write to/ })).toHaveCount(0);
  await rights.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("button", { name: "Change my answers" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Write the letter" })).toHaveCount(0);
});

test("garage quote: a wrong total is found, and a corrected one adds up", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Garage quote" })
    .click();
  const tool = await openTool(page);
  await tool.getByLabel("What is it for? (optional)").fill("Front brake discs and pads");
  await tool.getByLabel("Price, in pounds").fill("£321.00");
  await tool.getByRole("button", { name: "Add a line" }).click();
  await tool.getByLabel("What is it for? (optional)").nth(1).fill("MOT");
  await tool.getByLabel("Price, in pounds").nth(1).fill("54.85");
  await tool.getByLabel("No VAT on this line, such as an MOT fee").nth(1).check();
  await tool.getByLabel("VAT on the quote, in pounds (optional)").fill("64.20");
  await tool.getByLabel("Total on the quote, in pounds (optional)").fill("480");
  await tool.getByRole("button", { name: "Check the sums" }).click();
  await expect(
    tool.getByRole("heading", { name: "The total is £39.95 more than it should be" }),
  ).toBeVisible();

  await tool.getByLabel("Total on the quote, in pounds (optional)").fill("440.05");
  await tool.getByRole("button", { name: "Check the sums" }).click();
  await expect(tool.getByRole("heading", { name: "The sums add up" })).toBeVisible();
});

test("garage quote: a quote that the API refuses says why", async ({ page }) => {
  await page.goto("/quote");
  const tool = await openTool(page);
  await tool.getByLabel("Price, in pounds").fill("10");
  await tool.getByRole("button", { name: "Add a discount" }).click();
  await tool.getByLabel("Discount, in pounds").fill("50");
  await tool.getByRole("button", { name: "Check the sums" }).click();
  await expect(tool.getByText("The discounts are more than the prices.")).toBeVisible();
});

test("garage quote: each line is compared with the last MOT, and becomes a message", async ({
  page,
}) => {
  await page.goto("/quote");
  const tool = await openTool(page);
  await tool.getByLabel("Number plate (optional)").fill("yp17 kri");
  const lines = ["Front brake discs", "Suspension arm", "New battery"];
  for (const [index, text] of lines.entries()) {
    if (index > 0) await tool.getByRole("button", { name: "Add a line" }).click();
    await tool.getByLabel("What is it for? (optional)").nth(index).fill(text);
    await tool.getByLabel("Price, in pounds").nth(index).fill("100");
  }
  await tool.getByRole("button", { name: "Check the sums and the MOT" }).click();

  const mot = tool.getByRole("region", { name: "Your quote and the last MOT" });
  const line = (name: string) =>
    tool.getByRole("group", { name: `Line ${lines.indexOf(name) + 1}`, exact: true });
  await expect(tool.getByTestId("quote-car")).toContainText("Ford Fiesta");
  await expect(line("Front brake discs")).toContainText("Looks like this MOT item");
  await expect(line("Front brake discs")).toContainText("At the front, on both sides.");
  await expect(line("Suspension arm")).toContainText("Not clear");
  await expect(line("New battery")).toContainText("No match found");
  await expect(tool.getByRole("heading", { name: "The total should be £360.00" })).toBeVisible();

  // The message asks about the unclear and unmatched lines, and is copied only after a yes.
  await tool.getByRole("button", { name: "Write the message" }).click();
  const message = tool.getByLabel("Your message");
  await expect(message).toHaveValue(/Suspension arm: Can you tell me exactly which part/);
  await expect(message).toHaveValue(/New battery: Why is this needed/);
  const copy = tool.getByRole("button", { name: "Copy the message" });
  await expect(copy).toBeDisabled();
  await tool.getByLabel(/^I have read this message/).check();
  await expect(copy).toBeEnabled();
  await message.press("End");
  await message.pressSequentially("!");
  await expect(copy).toBeDisabled();

  await mot.getByRole("link", { name: "See the MOT items on the car" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Ford Fiesta/);
});

test("your rights: a dealer sale moves through the time limits, a private sale does not", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Your rights" }).click();
  const tool = await openTool(page);
  await tool.getByLabel("A dealer", { exact: true }).check();
  await tool.getByLabel("When did you get the car?").fill(daysAgo(10));
  await tool.getByLabel("When did you first notice the fault?").fill(daysAgo(5));
  await tool.getByLabel("Credit card").check();
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await expect(
    tool.getByRole("heading", { name: /return it for a full refund until/ }),
  ).toBeVisible();
  const here = tool.getByRole("listitem").filter({ hasText: "You are here" });
  await expect(here).toContainText("The first 30 days");
  await expect(tool.getByText(/more than £100 and not more than £30,000/)).toBeVisible();
  await expect(tool.getByText(/not for a charge card/)).toBeVisible();
  await tool.getByLabel("PCP finance").check();
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await expect(tool.getByText(/as if the finance company said it too/)).toBeVisible();

  await tool.getByLabel("When did you get the car?").fill(daysAgo(60));
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await expect(here).toContainText("Up to six months");

  await tool.getByLabel("When did you get the car?").fill(daysAgo(400));
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await expect(here).toContainText("After six months");

  await tool.getByLabel("A private seller").check();
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await expect(
    tool.getByRole("heading", { name: "The dealer rules do not cover a private sale" }),
  ).toBeVisible();
  await expect(here).toHaveCount(0);
});

test("your rights: the letter holds the car's own record", async ({ page }) => {
  await page.goto("/rights");
  const tool = await openTool(page);
  await tool.getByLabel("A dealer", { exact: true }).check();
  await tool.getByLabel("When did you get the car?").fill(daysAgo(10));
  await tool.getByLabel("When did you first notice the fault?").fill(daysAgo(5));
  await tool.getByLabel(/^Debit card/).check();
  await tool.getByRole("button", { name: "Check my rights" }).click();
  await tool.getByLabel("Return the car for a full refund").check();
  await tool.getByLabel("What is wrong with the car?").fill("The gearbox slips.");
  await tool.getByLabel("The dealer's name").fill("Kerb Cars Ltd");
  await tool.getByLabel("Your name").fill("Sam Driver");

  await tool.getByLabel("The car's number plate").fill("AB12 CDI");
  await tool.getByRole("button", { name: "Write the letter" }).click();
  await expect(
    tool.getByText(/not one of them. The letter has only the number plate/),
  ).toBeVisible();

  await tool.getByLabel("The car's number plate").fill("YP17 KRI");
  await tool.getByRole("button", { name: "Write it again" }).click();
  const letter = tool.getByLabel("Your letter");
  await expect(letter).toHaveValue(/2017 Ford Fiesta Zetec, number plate YP17KRI/);
  await expect(letter).toHaveValue(/last MOT test before I got it was on 14 March 2026/);
  await expect(tool.getByRole("button", { name: "Copy the letter" })).toBeDisabled();
  await tool.getByLabel(/^I have read this letter/).check();
  await expect(tool.getByRole("button", { name: "Copy the letter" })).toBeEnabled();
});

test("the pricing, about and privacy pages open, and lead back to a car check", async ({
  page,
}) => {
  await page.goto("/pricing");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Kerbscope is free");
  await expect(page.getByText("£9.99")).toHaveCount(0);
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "In one minute" })).toBeVisible();
  await page.goto("/about");
  await page.getByRole("main").getByRole("link", { name: "Check a car", exact: true }).click();
  await page.getByLabel(/number plate$/).fill("LD21 VWI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for LD21 VWI" })).toContainText(
    "Volkswagen Golf",
  );
});

// The privacy page says this. It holds for as long as this test passes.
test("privacy: with no list ticked only the theme is stored, and the names in a letter stay in the browser", async ({
  page,
  context,
}) => {
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await checkCar(page, "BD18 KMI");
  await ask(page, "Is it allowed in the ULEZ?");
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  await page.getByRole("button", { name: /^Switch to (?:light|dark) theme$/ }).click();
  await page.getByRole("button", { name: "My rights" }).click();
  const rights = await openTool(page);
  await rights.getByLabel("A dealer", { exact: true }).check();
  await rights.getByLabel("When did you get the car?").fill(daysAgo(10));
  await rights.getByLabel("When did you first notice the fault?").fill(daysAgo(2));
  await rights.getByLabel("Credit card").check();
  await rights.getByRole("button", { name: "Check my rights" }).click();
  await rights.getByLabel("Return the car for a full refund").check();
  await rights.getByLabel("What is wrong with the car?").fill("The brakes grind.");
  await rights.getByLabel("The dealer's name").fill("Sample Motors");
  await rights.getByLabel("Your name").fill("Sam Sample");
  await rights.getByRole("button", { name: "Write the letter" }).click();
  await expect(rights.getByLabel("Your letter")).toHaveValue(/Sam Sample/);

  expect(sent.some((request) => request.includes("ULEZ"))).toBe(true);
  expect(sent.filter((request) => /Sam Sample|Sample Motors|grind/.test(request))).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  const stored = await page.evaluate(() => [
    Object.keys(localStorage),
    Object.keys(sessionStorage),
  ]);
  expect(stored).toEqual([["kerbscope-theme"], []]);
});
