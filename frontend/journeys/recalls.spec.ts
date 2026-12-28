import { expect, test } from "@playwright/test";

const recalls = (page: import("@playwright/test").Page) =>
  page.getByRole("article", { name: /^Recalls for/ });

test("recalls for a sample car, from a question to every recall in DVSA's words", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/^Ask a question/).fill("Any recalls on LD21 VWI?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  await expect(recalls(page)).toContainText("DVSA does not say if this car has a recall");
  await expect(recalls(page)).toContainText(/\d recalls may apply to a Golf of this age/);
  // The most serious one comes first.
  await expect(recalls(page).getByRole("listitem").first()).toContainText(
    "DVSA's record says: do not drive",
  );
  await recalls(page)
    .getByRole("button", { name: /^View details/ })
    .click();
  const all = page.getByRole("dialog").getByRole("listitem");
  expect(await all.count()).toBeGreaterThan(2);
  await expect(all.first()).toContainText("R/2021/320");
  await expect(page.getByRole("dialog")).toContainText("Open Government Licence v3.0");
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  expect(page.url()).not.toMatch(/LD21/i);
});

test("a sample car with a recall that is not fixed, and one with DVSA's plain no", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try WN16 VDI" }).click();
  await expect(page.getByRole("article", { name: "Result for WN16 VDI" })).toContainText(
    "Ask for the safety recall to be fixed before you buy",
  );
  await page.getByRole("button", { name: "Safety recalls" }).click();
  await expect(recalls(page)).toContainText("This car has a safety recall that still needs fixing");
  await expect(recalls(page).getByRole("link", { name: "See which recall" })).toHaveAttribute(
    "href",
    "https://www.gov.uk/check-vehicle-recall",
  );

  await page.getByLabel(/^Ask about/).fill("Any recalls on LB20 EVI?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(recalls(page).last()).toContainText(
    "DVSA's record shows no recall that still needs fixing",
  );
});

// The journeys run with the AI off, so nothing can tell what an unusual question is about. The four topics
// show, as they do for every typed question that our code does not answer itself (#334).
test("a recall question about something else gets no recall card until the person says it is the car", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try YP17 KRI" }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();

  await page.getByLabel(/^Ask about/).fill("any recalls on my washing machine?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const choices = page.getByRole("group", { name: "What do you need help with?" });
  await expect(choices).toBeVisible();
  await expect(recalls(page)).toHaveCount(0);

  await choices.getByRole("button", { name: "Car history and MOT" }).click();
  await expect(recalls(page)).toContainText(
    "This is about the Ford Fiesta Zetec, YP17 KRI. For another car, type its number plate.",
  );
  await expect(recalls(page)).toHaveCount(1);

  // A question of only car words needs no choice.
  await page.getByLabel(/^Ask about/).fill("Any recalls on the Fiesta?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(recalls(page)).toHaveCount(2);
  await expect(recalls(page).last()).not.toContainText("For another car");
});
