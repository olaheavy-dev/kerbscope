import { readFile } from "node:fs/promises";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { check } from "./sample-car";

/** Clicks a save button and reads the file that comes. */
async function save(page: Page, button: string, inside: Page | Locator = page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    inside.getByRole("button", { name: button }).click(),
  ]);
  // The browser runs in a container, so the file is copied here first.
  const file = test.info().outputPath(download.suggestedFilename());
  await download.saveAs(file);
  return { name: download.suggestedFilename(), bytes: await readFile(file) };
}

/** Opens a car's report card in the chat, then the window with the whole card. */
async function openWholeCard(page: Page, plate: string) {
  const spaced = `${plate.slice(0, 4)} ${plate.slice(4)}`;
  const car = await check(page, spaced);
  await car.getByRole("button", { name: "Report card" }).click();
  const report = page.getByRole("article", { name: `Report card for ${spaced}` });
  await report.getByRole("button", { name: "View details" }).click();
  return page.getByRole("dialog");
}

/** The words in the PDF, line after line. The picture has the same lines, from the same code. */
const wordsIn = (pdf: string) =>
  [...pdf.matchAll(/\((.*)\) Tj/g)].map(([, line]) => line!.replace(/\\(.)/g, "$1")).join(" ");

for (const plate of ["YP17KRI", "MK15CLI", "BD18KMI", "NK25ZTI"]) {
  test(`${plate}: the saved card has every word that the window shows`, async ({ page }) => {
    const whole = await openWholeCard(page, plate);
    const card = whole.getByRole("article", { name: "Report card" });
    await expect(card).toBeVisible();
    const shown = await card.evaluate((article) => {
      const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
      const words: string[] = [];
      while (walker.nextNode()) words.push(walker.currentNode.textContent!.trim());
      return words.filter(Boolean);
    });
    expect(shown.length).toBeGreaterThan(20);
    const saved = wordsIn((await save(page, "Save as a PDF", whole)).bytes.toString("latin1"));
    if (plate === "BD18KMI") {
      const pins = card.getByTestId("card-pin");
      await expect(pins.filter({ hasText: "1" })).toHaveCSS("border-top-style", "dashed");
      await expect(pins.filter({ hasText: "2" })).toHaveCSS("border-top-style", "solid");
      expect(saved).toContain("A dashed pin marks a part the car hides in this picture.");
    }
    expect(shown.filter((words) => !saved.includes(words))).toEqual([]);
    expect(saved.replace(/\s/g, "")).not.toContain(plate);
  });
}

for (const { plate, first, status } of [
  { plate: "MK15CLI", first: "Mileage", status: "Problem found" },
  { plate: "BD18KMI", first: "MOT", status: "Problem found" },
  { plate: "NK25ZTI", first: "MOT", status: "Not known" },
  { plate: "LB20EVI", first: "MOT", status: "Good" },
]) {
  test(`${plate}: the card starts with ${first}, ${status}`, async ({ page }) => {
    const whole = await openWholeCard(page, plate);
    const row = whole.getByRole("article").locator("section[data-status]").first();
    await expect(row).toContainText(first);
    await expect(row).toContainText(status);
  });
}

test("the report card in the chat: look at it, save it, and stay in the chat", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try LD21 VWI" }).click();
  await page.getByRole("button", { name: "Report card" }).click();
  await expect(page.getByRole("article", { name: "Report card for LD21 VWI" })).toBeVisible();

  await page.getByLabel(/^Ask about/).fill("Make a report card for YP17 KRI");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const card = page.getByRole("article", { name: "Report card for YP17 KRI" });
  await expect(card).toContainText("Worth a look, but ask about 2 things from the last MOT");
  await expect(card).not.toContainText("YP17");

  const picture = await save(page, "Save as a picture", card);
  expect(picture.name).toBe("report-card-2017-ford-fiesta-zetec.png");
  expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(picture.bytes.readUInt32BE(16)).toBe(1440);
  await expect(card).toContainText("Your card is ready, without the number plate.");

  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog");
  await expect(whole.getByTestId("card-pin")).toHaveText(["1", "2"]);
  await expect(whole).toContainText("Money owed on the car, theft and write-offs.");
  const hidden = (await save(page, "Save as a PDF", whole)).bytes.toString("latin1");
  expect(hidden).toContain("Money owed on the car");
  expect(hidden).not.toContain("YP17");
  await whole.getByRole("checkbox", { name: "Show the number plate on the card" }).check();
  const pdf = await save(page, "Save as a PDF", whole);
  expect(pdf.name).not.toMatch(/yp17/i);
  expect(pdf.bytes.toString("latin1")).toContain("(YP17 KRI) Tj");

  await page.goBack();
  await expect(whole).toBeHidden();
  await expect(card).toContainText("YP17 KRI");
  expect(page.url()).not.toMatch(/YP17|card/i);
});
