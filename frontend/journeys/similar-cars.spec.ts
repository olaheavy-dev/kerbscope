import { expect, type Page, test } from "@playwright/test";

const similar = (page: Page) => page.getByRole("article", { name: /^Similar cars for/ });

test("similar cars for a sample car, from a question to the way we count", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/^Ask a question/).fill("What do cars like YP17 KRI fail on?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  // DVSA's own open results for 2025, so these figures change only with a new year's file.
  await expect(similar(page)).toContainText("Cars like this Fiesta");
  await expect(similar(page)).toContainText(
    "Based on 116,198 full MOT tests of 9 year old Fiestas in 2025.",
  );
  await expect(similar(page)).toContainText("About 1 in 3 failed their MOT first time");
  await expect(
    similar(page).getByRole("list", { name: "Failed their MOT first time" }),
  ).toContainText("34%");
  await expect(similar(page)).toContainText("Mileage: normal for its age");
  // This car's own last MOT names its suspension, and not its lights.
  const parts = similar(page).getByRole("list", { name: "Parts they failed on" });
  await expect(parts.getByRole("listitem").first()).toContainText("Lights and electrics");
  // Each part has its own picture beside its name.
  for (const [name, part] of [
    ["Lights and electrics", "lights"],
    ["Suspension", "suspension"],
  ] as const) {
    const row = parts.getByRole("listitem").filter({ hasText: name });
    await expect(row.locator("svg")).toHaveAttribute("data-part", part);
  }
  await expect(parts.getByRole("listitem").filter({ hasText: "Also on this car" })).toContainText(
    "Suspension",
  );

  await similar(page).getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("dialog")).toContainText("Open Government Licence v3.0");
  await expect(page.getByRole("dialog").getByRole("img", { name: /by age/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();

  await similar(page).getByRole("button", { name: "Viewing checklist" }).click();
  const checklist = page.getByRole("dialog", { name: "Viewing checklist" });
  await expect(checklist).toBeVisible();
  // The road over the list fills with each check, and the browser keeps the progress (#515).
  await expect(checklist.getByRole("status")).toHaveText(/^0 of \d+ done\.$/);
  await checklist.getByRole("checkbox").first().check();
  await expect(checklist.getByRole("status")).toHaveText(/^1 of \d+ done\.$/);
  await expect(checklist.locator("[data-check=done]")).toHaveCount(1);
  await page.goBack();
  await expect(checklist).toBeHidden();
  await similar(page).getByRole("button", { name: "Viewing checklist" }).click();
  await expect(checklist.getByRole("status")).toHaveText(/^1 of \d+ done\.$/);
  await expect(checklist.locator("[data-check=done]")).toHaveCount(1);
  await page.goBack();
  expect(page.url()).not.toMatch(/YP17/i);
});

for (const [plate, says] of [
  ["NK25 ZTI", "This car has no MOT on record yet"],
  ["WN16 VDI", "We found too few cars like this one"],
  ["MK15 CLI", "We do not compare this car, because its own readings go down."],
] as const) {
  test(`similar cars says plainly what it cannot compare (${plate})`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: `Try ${plate}` }).click();
    await page.getByRole("button", { name: "Similar cars" }).click();
    await expect(similar(page)).toContainText(says);
  });
}
