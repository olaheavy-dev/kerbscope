import { readFile } from "node:fs/promises";

import { expect, test, type Page } from "@playwright/test";

/** Clicks a save button and reads the file that comes. */
async function save(page: Page, button: string) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: button }).click(),
  ]);
  // The browser runs in a container, so the file is copied here first.
  const file = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(file);
  return { name: download.suggestedFilename(), bytes: await readFile(file) };
}

/** The words in the PDF, line after line. The picture has the same lines, from the same code. */
const wordsIn = (pdf: string) =>
  [...pdf.matchAll(/\((.*)\) Tj/g)].map(([, line]) => line!.replace(/\\(.)/g, "$1")).join(" ");

for (const plate of ["YP17KRI", "MK15CLI", "BD18KMI", "NK25ZTI"]) {
  test(`${plate}: the saved card has every word that the page has`, async ({ page }) => {
    await page.goto(`/cases/${plate}/card`);
    const card = page.getByRole("article", { name: "Report card" });
    await expect(card).toBeVisible();
    const shown = await card.evaluate((article) => {
      const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
      const words: string[] = [];
      while (walker.nextNode()) words.push(walker.currentNode.textContent!.trim());
      return words.filter(Boolean);
    });
    expect(shown.length).toBeGreaterThan(20);
    const saved = wordsIn((await save(page, "Save as a PDF")).bytes.toString("latin1"));
    expect(shown.filter((words) => !saved.includes(words))).toEqual([]);
    expect(saved.replace(/\s/g, "")).not.toContain(plate);
  });
}

test("a car with faults: from the car page to a saved picture and PDF", async ({ page }) => {
  await page.goto("/cases/YP17KRI");
  await page.getByRole("link", { name: "Report card" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Car report card");
  const card = page.getByRole("article", { name: "Report card" });
  await expect(card).toContainText("Worth a look, but ask about 2 things from the last MOT");
  await expect(card).toContainText("Money owed on the car, theft and write-offs.");
  await expect(page.getByTestId("card-pin")).toHaveText(["1", "2"]);
  await expect(card).not.toContainText("YP17");

  const picture = await save(page, "Save as a picture");
  expect(picture.name).toBe("report-card-2017-ford-fiesta-zetec.png");
  expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(picture.bytes.readUInt32BE(16)).toBe(1440);

  const hidden = (await save(page, "Save as a PDF")).bytes.toString("latin1");
  expect(hidden).toContain("Worth a look, but");
  expect(hidden).toContain("Money owed on the car");
  expect(hidden).not.toContain("YP17");

  await page.getByRole("checkbox", { name: "Show the number plate" }).check();
  await expect(card).toContainText("YP17 KRI");
  const shown = await save(page, "Save as a PDF");
  expect(shown.name).not.toMatch(/yp17/i);
  expect(shown.bytes.toString("latin1")).toContain("(YP17 KRI) Tj");

  await page.getByRole("link", { name: "Back to the car" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Ford Fiesta/);
});

for (const { plate, first, status } of [
  { plate: "MK15CLI", first: "Mileage", status: "Problem found" },
  { plate: "BD18KMI", first: "MOT", status: "Problem found" },
  { plate: "NK25ZTI", first: "MOT", status: "Not known" },
  { plate: "LB20EVI", first: "MOT", status: "Good" },
]) {
  test(`${plate}: the card starts with ${first}, ${status}`, async ({ page }) => {
    await page.goto(`/cases/${plate}/card`);
    const row = page.getByRole("article").locator("section[data-status]").first();
    await expect(row).toContainText(first);
    await expect(row).toContainText(status);
  });
}

test("the chat opens the card for its car", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox").first().fill("LD21 VWI");
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "Report card" }).click();
  await expect(page.getByRole("article")).toContainText("Nothing worrying on its records");
});

test("the report card in the chat: look at it, save it, and stay in the chat", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/^Ask a question/).fill("Make a report card for YP17 KRI");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const card = page.getByRole("article", { name: "Report card for YP17 KRI" });
  await expect(card).toContainText("Worth a look, but ask about 2 things from the last MOT");
  await expect(card).not.toContainText("YP17");

  const picture = await save(page, "Save as a picture");
  expect(picture.name).toBe("report-card-2017-ford-fiesta-zetec.png");
  expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
  await expect(card).toContainText("Your card is ready.");

  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog");
  await expect(whole.getByTestId("card-pin")).toHaveText(["1", "2"]);
  await whole.getByRole("checkbox", { name: "Show the number plate on the card" }).check();
  const pdf = await save(page, "Save as a PDF");
  expect(pdf.name).not.toMatch(/yp17/i);
  expect(pdf.bytes.toString("latin1")).toContain("(YP17 KRI) Tj");

  await page.goBack();
  await expect(whole).toBeHidden();
  await expect(card).toContainText("YP17 KRI");
  expect(page.url()).not.toMatch(/YP17|card/i);
});
