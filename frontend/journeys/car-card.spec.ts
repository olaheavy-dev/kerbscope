import { expect, type Page, type Response, test } from "@playwright/test";

async function check(page: Page, plate: string) {
  await page.goto("/");
  await expect(page.getByText("This demo has made-up cars only.")).toBeVisible();
  await page.getByLabel("Number plate", { exact: true }).fill(plate);
  await page.getByRole("button", { name: "Check this car" }).click();
  return page.getByRole("article", { name: `Result for ${plate}` });
}

test("car card: a short answer, with everything else in the window", async ({ page }) => {
  const card = await check(page, "YP17 KRI");
  await expect(card).toContainText("Front brake discs worn or scored");
  await expect(card).not.toContainText("Nearside");
  await expect(card.getByRole("list", { name: "At a glance" })).toContainText("54,120 miles");
  await expect(card.getByRole("region", { name: "New logbook" })).toHaveCount(0);

  // The window opens with no 3D code. It comes only when somebody asks for the 3D car.
  const scripts: Response[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) scripts.push(response);
  });
  await card.getByRole("button", { name: "View details" }).click();
  const details = page.getByRole("dialog");
  await expect(details.getByRole("list", { name: "MOT items in full" })).toContainText(
    "Nearside and offside front brake disc worn, pitted or scored",
  );
  await expect(details).toContainText("Mileage over time");
  await expect(details.getByRole("button", { name: "View in 3D" })).toBeVisible();
  await expect(details.locator("canvas")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  for (const script of scripts) expect(await script.text()).not.toContain("WebGLRenderer");

  scripts.length = 0;
  await details.getByRole("button", { name: "View in 3D" }).click();
  await expect
    .poll(async () => (await Promise.all(scripts.map((one) => one.text()))).join())
    .toContain("WebGLRenderer");
  await details.getByRole("button", { name: "Show the picture" }).click();

  await details.getByRole("button", { name: "Viewing" }).click();
  await expect(details.getByRole("heading", { name: "When you go to see it" })).toBeInViewport();
  await details.getByRole("checkbox", { name: /^Brake firmly/ }).check();
  await expect(details).toContainText("1 of 7 done.");
  expect(page.url()).not.toMatch(/YP17|#/i);
  await page.goBack();
  await expect(details).toBeHidden();

  // The ticks are still there after a new visit.
  await (await check(page, "YP17 KRI")).getByRole("button", { name: "View details" }).click();
  await expect(details.getByRole("checkbox", { name: /^Brake firmly/ })).toBeChecked();
});

test("car card: a new logbook gets a question, and is never called a new owner", async ({
  page,
}) => {
  const card = await check(page, "SF14 HTI");
  const logbook = card.getByRole("region", { name: "New logbook" });
  await expect(logbook).toContainText("Its record does not say which.");
  await expect(logbook).toContainText("Why did DVLA issue a new logbook on");
  await expect(logbook).not.toContainText(/owner/i);
  await card.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("dialog").getByRole("listitem")).toContainText([
    /Why did DVLA issue a new logbook on/,
  ]);
});

test("car card: a car with a dangerous fault is never one to drive", async ({ page }) => {
  const card = await check(page, "BD18 KMI");
  await expect(card.getByRole("list", { name: "On the last MOT" })).toContainText(
    "Front right brake hose damaged and likely to fail",
  );
  await card.getByRole("button", { name: "View details" }).click();
  const own = page.getByRole("dialog").getByRole("list", { name: "For this car" });
  await expect(own).toContainText("Do not drive it yet.");
  await expect(own).not.toContainText("quiet road");
});
