import { expect, test } from "@playwright/test";

// The example under the chat (#375) promises four things. A person reads it, then checks the made-up Fiesta YP17 KRI,
// which has the same fault, and the real API and page keep each promise.
test("a person reads the example, checks a car, and gets what the example promised", async ({
  page,
}) => {
  await page.goto("/");
  // The notice needs an answer from the API, so the form is ready once it shows.
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  const example = page.getByRole("region", { name: "Follow one fault" });
  const words = "worn, pitted or scored, but not seriously weakened";
  await expect(example.getByText(words)).toBeVisible();
  await expect(example.getByRole("list", { name: "Not a fail" })).toContainText("Advisory");
  await example.getByText("Not checked").scrollIntoViewIfNeeded();
  await expect(example.locator("svg[data-fault-line=drawn] path")).toHaveCount(5);

  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByLabel(/number plate$/).press("Enter");
  const result = page.getByRole("article", { name: "Result for YP17 KRI" });
  await expect(result).toBeInViewport();
  await expect(example).toHaveCount(0);

  await result.getByRole("button", { name: /^View details/ }).click();
  const details = page.getByRole("dialog");
  // See the fault on the car: the tester's words, and a marker on the picture.
  await expect(details).toContainText(words);
  await expect(details.getByRole("button", { name: /brake disc/i }).first()).toBeVisible();
  // We do not guess: an advisory is not a fail.
  await expect(details).toContainText(/An advisory does not make a car fail its MOT\./);
  // We say what we do not check.
  await expect(details).toContainText("What we did not check");
  await expect(details).toContainText("Outstanding finance");
  await expect(details).toContainText("Stolen or written off");

  // Know what to ask: the answer about this one fault has the question.
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await page.getByRole("button", { name: /^What does this mean\? .*front brake disc/i }).click();
  await expect(page.getByTestId("chat-turn").last()).toContainText(
    /Has this been checked or put right since [^?]+\? Can I see the bill\?/,
  );
});
