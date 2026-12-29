import { readFile } from "node:fs/promises";

import { expect, type Page, type Response, test } from "@playwright/test";

import { check } from "./sample-car";

test("car card: a short answer, with everything else in the window", async ({ page }) => {
  const card = await check(page, "YP17 KRI");
  await expect(card).toContainText("Front brake discs worn or scored");
  await expect(card).not.toContainText("Nearside");
  const brakes = card.getByRole("listitem").filter({ hasText: "Front brake discs worn or scored" });
  await expect(brakes.locator('svg[data-part="brakes"]')).toBeVisible();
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

  await details.getByRole("button", { name: "Checklist" }).click();
  await expect(details.getByRole("heading", { name: "Viewing checklist" })).toBeInViewport();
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

test("car card: check, look, copy and save, with no plate in any address", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname, search } = new URL(request.url());
    asked.push(decodeURIComponent(pathname + search));
  });

  const card = await check(page, "YP17 KRI");
  await card.getByRole("button", { name: "View details" }).click();
  const details = page.getByRole("dialog");
  await details.getByRole("button", { name: "Copy summary" }).click();
  await expect(details.getByRole("button", { name: "Summary copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Kerbscope car check: YP17 KRI");
  expect(copied).toContain("Sample data, not a real car.");
  expect(page.url()).not.toMatch(/YP17/i);
  await page.goBack();

  await card.getByRole("button", { name: "Report card" }).click();
  const report = page.getByRole("article", { name: "Report card for YP17 KRI" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    report.getByRole("button", { name: "Save as a PDF" }).click(),
  ]);
  const file = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(file);
  expect((await readFile(file)).subarray(0, 4).toString()).toBe("%PDF");
  expect(download.suggestedFilename()).not.toMatch(/yp17/i);

  // Every step in the browser's history, not only the one on the screen.
  const history = await page.evaluate(() =>
    (window as unknown as { navigation: { entries(): { url: string }[] } }).navigation
      .entries()
      .map(({ url }) => url),
  );
  expect(history.length).toBeGreaterThan(0);
  expect(history.join()).not.toMatch(/YP17/i);
  expect(asked.length).toBeGreaterThan(0);
  expect(asked.filter((address) => /yp17/i.test(address))).toEqual([]);
});

for (const old of ["/cases/YP17KRI", "/cases/YP17KRI/card", "/cases/yp17%20kri?from=YP17KRI"]) {
  test(`car card: the old address ${old} opens the home page`, async ({ page }) => {
    const response = await page.request.get(old, { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    // A query comes along unchanged. The plate in the path does not.
    expect(response.headers()["location"]).toBe(old.includes("?") ? "/?from=YP17KRI" : "/");
    await page.goto(old.split("?")[0]!);
    await expect(page.getByLabel(/number plate$/)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/");
  });
}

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
