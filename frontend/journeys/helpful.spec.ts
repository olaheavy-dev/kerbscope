import { expect, type Page, test } from "@playwright/test";

/** The next rating that the API takes. */
const accepted = (page: Page) =>
  page.waitForResponse(
    (response) => response.url().endsWith("/api/v1/assistant/ratings") && response.status() === 204,
  );

test("was this helpful: the real API takes a No, then a reason, for one rating", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();

  await page.getByLabel(/number plate$/).fill("Can I rely on it?");
  await page.getByLabel(/number plate$/).press("Enter");
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  const answer = page.getByRole("article", { name: "Answer" });

  const no = accepted(page);
  await answer.getByRole("button", { name: "No", exact: true }).press("Enter");
  const first = (await no).request().postDataJSON() as { id: string; factIds: string[] };
  await expect(answer.getByText("What was wrong? You can skip this.")).toBeFocused();
  await expect(answer.getByText("Thank you.")).toBeVisible();
  expect(first.factIds.length).toBeGreaterThan(0);

  const reason = accepted(page);
  await answer.getByRole("button", { name: "Something is missing" }).click();
  expect((await reason).request().postDataJSON()).toEqual({
    ...first,
    topic: "mot-history-analyst",
    isHelpful: false,
    reasons: ["Missing"],
  });
  await expect(answer.getByRole("button", { name: "Something is missing" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(page.url()).not.toContain(first.id);
});
