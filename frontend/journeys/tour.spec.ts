import { expect, test } from "@playwright/test";

// "Show me around" (#407), with the real API: a new visitor starts the tour, tries a step with the made-up Fiesta
// YP17 KRI, comes back to the tour, tries another step for that car, and closes it.
test("a visitor takes the tour, checks a car from it, goes on and closes it", async ({ page }) => {
  await page.goto("/");
  // The notice needs an answer from the API, so the form is ready once it shows.
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  const tour = page.getByRole("article", { name: "Show me around" });
  await expect(tour).toHaveCount(0);

  await page.getByRole("button", { name: "Show me around" }).click();
  await expect(tour).toContainText("Step 1 of 5");
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(tour.getByRole("heading")).toHaveText("See what we found");
  await tour.getByRole("button", { name: "Enter a number plate" }).click();
  await expect(page.getByLabel(/number plate$/)).toBeFocused();
  await page.keyboard.type("YP17 KRI");
  await page.keyboard.press("Enter");

  // What the step says: our answer first, then the last MOT, and what we did not check.
  const result = page.getByRole("article", { name: "Result for YP17 KRI" });
  await expect(result).toBeInViewport();
  await expect(result).toContainText("Worth viewing, but ask about");
  await expect(result.getByRole("list", { name: "On the last MOT" })).toBeVisible();
  await expect(result).toContainText("We did not check for");
  // What the hint says.
  await expect(result).toContainText("The details have a viewing checklist.");
  await result.getByRole("button", { name: /^View details/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Viewing checklist");
  await page.keyboard.press("Escape");
  await result.getByRole("button", { name: "Hide this hint" }).click();
  await expect(result).not.toContainText("The details have a viewing checklist.");

  // The tour is where it was, and knows the car now.
  await expect(tour).toContainText("Step 2 of 5");
  await expect(tour.getByRole("button", { name: "Open this car's card" })).toBeVisible();
  await tour.getByRole("button", { name: "Next" }).click();
  await tour.getByRole("button", { name: "Open the quote check" }).click();
  await page.getByRole("button", { name: "Type in the quote" }).click();
  await expect(page.getByRole("dialog").getByLabel("Number plate (optional)")).toHaveValue(
    /^YP17 ?KRI$/,
  );
  await page.keyboard.press("Escape");

  await tour.getByRole("button", { name: "Close the tour" }).click();
  await expect(tour).toHaveCount(0);
  await expect(result).toBeInViewport();
  await expect(page.getByTestId("chat-turn")).toHaveCount(2);
});
