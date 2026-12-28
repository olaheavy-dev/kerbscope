import { expect, type Page, type Response, test } from "@playwright/test";

async function check(page: Page, plate: string) {
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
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
  await expect(details).toContainText("1 of 8 done.");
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

for (const plate of ["BD18 KMI", "SF14 HTI", "WN16 VDI"])
  test(`car card: no line says to drive ${plate} yet`, async ({ page }) => {
    const card = await check(page, plate);
    await card.getByRole("button", { name: "View details" }).click();
    const details = page.getByRole("dialog");
    const own = details.getByRole("list", { name: "For this car" }).getByRole("listitem");
    await expect(own.first()).toContainText("Do not drive it");
    await expect(details).not.toContainText(/quiet road|rough road|test drive/);
    await expect(details).toContainText("Drive it only when that is safe and legal.");
  });

test("car card: the link to the car's page takes one press of Back to undo", async ({ page }) => {
  const card = await check(page, "YP17 KRI");
  await card.getByRole("button", { name: "View details" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Open this car as a page" }).click();
  await expect(page).toHaveURL(/\/cases\/YP17KRI$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(card).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  // Nothing blocks the chat, and the window still opens.
  await card.getByRole("button", { name: "View details" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(card).toBeVisible();
});

// The sample has a silver body and two amber disc highlights. Hide the numbered
// buttons so they cannot pass this check when the model itself is unlit.
async function bothDiscsLit(page: Page) {
  const shot = await page.locator("canvas").screenshot({
    scale: "css",
    style: "dialog button[aria-pressed] { visibility: hidden !important; }",
  });
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = "data:image/png;base64," + png;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, image.width, image.height);
    // Count separate bands of amber across the car, allowing for shading.
    const columns = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]!;
      const g = data[i + 1]!;
      const b = data[i + 2]!;
      if (r > g + 45 && g > b + 30) columns.add((i / 4) % image.width);
    }
    const starts = [...columns].filter(
      (x) => !columns.has(x - 1) && columns.has(x + 1) && columns.has(x + 2),
    );
    return starts.length === 2;
  }, shot.toString("base64"));
}

test("a buyer can see the explained brake discs on the car in chat", async ({ page }) => {
  test.slow();
  const card = await check(page, "YP17 KRI");
  await card.getByRole("button", { name: /What does this mean.*brake discs/i }).click();
  await page.getByRole("button", { name: "See it on the car" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", {
      name: /^MOT item .*Nearside and offside front brake disc/,
      pressed: true,
    }),
  ).toBeVisible({ timeout: 20000 });
  await expect(dialog).toContainText("The MOT text names both sides");
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect.poll(() => bothDiscsLit(page), { timeout: 20000 }).toBe(true);
  await page.goBack();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "See it on the car" })).toBeFocused();
  expect(page.url()).not.toMatch(/YP17|#/i);
});

test("a buyer can compare brake discs from the MOT answer", async ({ page }) => {
  test.slow();
  const card = await check(page, "YP17 KRI");
  await card.getByRole("button", { name: /What does this mean.*brake discs/i }).click();
  const open = page.getByRole("button", { name: "See what this looks like" });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Brake disc wear" });
  await expect(dialog.getByText("Good disc")).toBeVisible();
  await expect(dialog.getByText("Worn disc")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Zoom in" })).toBeEnabled({ timeout: 20000 });
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(open).toBeFocused();
});

for (const [plate, official] of [
  ["KT26 ZZI", true],
  ["NK25 ZTI", false],
] as const) {
  test(`a buyer checks the first MOT date in the car window for ${plate}`, async ({ page }) => {
    const card = await check(page, plate);
    await card.getByRole("button", { name: "View details" }).click();
    const window = page.getByRole("dialog");
    await window.getByRole("button", { name: "Checks", exact: true }).click();
    const section = window.locator("summary").filter({ hasText: "Before the next MOT" });
    if (official) {
      await expect(section).toContainText(/15 June 20\d\d/);
      await expect(section).toContainText("DVSA");
      await expect(section).not.toContainText("worked this out");
    } else {
      await expect(section).toContainText(
        /The first MOT is due in June 20\d\d in England, Scotland and Wales/,
      );
      await expect(section).toContainText("We worked this out");
    }
    await section.click();
    await expect(
      window.getByRole("link", { name: "When a car needs its first MOT, on GOV.UK" }),
    ).toBeVisible();
  });
}
