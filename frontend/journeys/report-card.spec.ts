import { readFile } from "node:fs/promises";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { PICTURE_CREDIT } from "../src/lib/reportCard/credit";
import { check } from "./sample-car";

/** A file name has hyphens, so a plate is looked for by its letters and digits only. */
const plain = (text: string) => text.replace(/[^a-z0-9]/gi, "").toUpperCase();

/** Every sample car: MockVehicleDataProvider.cs has the same list. */
const ALL_PLATES = [
  "YP17 KRI",
  "LD21 VWI",
  "MK15 CLI",
  "BD18 KMI",
  "SF14 HTI",
  "NK25 ZTI",
  "KT26 ZZI",
  "WN16 VDI",
  "LB20 EVI",
];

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
    const file = await save(page, "Save as a PDF", whole);
    const bytes = file.bytes.toString("latin1");
    const saved = wordsIn(bytes);
    expect(saved).toContain(PICTURE_CREDIT);
    if (plate === "BD18KMI") {
      const pins = card.getByTestId("card-pin");
      await expect(pins.filter({ hasText: "1" })).toHaveCSS("border-top-style", "dashed");
      await expect(pins.filter({ hasText: "2" })).toHaveCSS("border-top-style", "solid");
      expect(saved).toContain("A dashed pin marks a part the car hides in this picture.");
    }
    expect(shown.filter((words) => !saved.includes(words))).toEqual([]);
    // The title is in the bytes too.
    for (const text of [saved, file.name, bytes]) expect(plain(text)).not.toContain(plate);
  });
}

for (const { plate, first, status } of [
  { plate: "MK15CLI", first: "Mileage", status: "Problem found" },
  { plate: "BD18KMI", first: "MOT validity", status: "Problem found" },
  { plate: "NK25ZTI", first: "MOT validity", status: "Not known" },
  { plate: "LB20EVI", first: "MOT validity", status: "Good" },
]) {
  test(`${plate}: the card starts with ${first}, ${status}`, async ({ page }) => {
    const whole = await openWholeCard(page, plate);
    const row = whole.getByRole("article").locator("section[data-status]").first();
    await expect(row).toContainText(first);
    await expect(row).toContainText(status);
  });
}

for (const plate of ALL_PLATES) {
  test(`${plate}: the saved picture shows the card on the screen, and no number plate`, async ({
    page,
  }) => {
    // The browser writes each word on the picture with this call, so this is what the picture says.
    await page.addInitScript(() => {
      const written: string[] = [];
      Object.assign(window, { written });
      const { fillText } = CanvasRenderingContext2D.prototype;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...place) {
        written.push(text);
        return fillText.call(this, text, ...place);
      };
    });
    const car = await check(page, plate);
    const answer = (await car.getByRole("heading").first().textContent())!;
    await car.getByRole("button", { name: "Report card" }).click();
    const report = page.getByRole("article", { name: `Report card for ${plate}` });
    const card = report.getByRole("region", { name: "The card" });
    await expect(card).toContainText(answer);

    const words = (text: string) => text.replace(/\s/g, "");
    const saved = async () => {
      await page.evaluate(() => ((window as unknown as { written: string[] }).written.length = 0));
      const file = await save(page, "Save as a picture", report);
      const written = await page.evaluate(
        () => (window as unknown as { written: string[] }).written,
      );
      // The first half only finds how tall the picture is.
      return { ...file, words: words(written.slice(written.length / 2).join("")) };
    };
    const hidden = await saved();
    // The credit is only on the saved picture, because that picture leaves our site.
    // The van is the one car with nothing by vinish.dev in it.
    const isVan = /van/.test((await card.locator("img").getAttribute("src"))!);
    const credit = isVan ? "" : words(PICTURE_CREDIT);
    expect(hidden.words).toBe(words((await card.textContent())!) + credit);
    for (const text of [hidden.words, hidden.name, hidden.bytes.toString("latin1")]) {
      expect(plain(text)).not.toContain(plain(plate));
    }

    await report.getByRole("checkbox", { name: "Show the number plate on the card" }).check();
    const shown = await saved();
    expect(shown.words).toBe(words((await card.textContent())!) + credit);
    expect(shown.words).toContain(words(plate));
    expect(shown.name).toBe(hidden.name);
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
  await expect(card).toContainText("Worth viewing, but ask about 2 items from the last MOT");
  await expect(card).not.toContainText("YP17");

  const picture = await save(page, "Save as a picture", card);
  expect(picture.name).toBe("report-card-2017-ford-fiesta-zetec.png");
  expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
  expect(picture.bytes.readUInt32BE(16)).toBe(1440);
  await expect(card).toContainText("Your report card is ready, without the number plate.");

  await card.getByRole("button", { name: "View details" }).click();
  const whole = page.getByRole("dialog");
  await expect(whole.getByTestId("card-pin")).toHaveText(["1", "2"]);
  await expect(whole).toContainText("Money owed on the car, theft and write-offs.");
  const hidden = (await save(page, "Save as a PDF", whole)).bytes.toString("latin1");
  expect(hidden).toContain("Money owed on the car");
  expect(plain(hidden)).not.toContain("YP17KRI");
  await whole.getByRole("checkbox", { name: "Show the number plate on the card" }).check();
  const pdf = await save(page, "Save as a PDF", whole);
  expect(pdf.name).not.toMatch(/yp17/i);
  expect(pdf.bytes.toString("latin1")).toContain("(YP17 KRI) Tj");

  await page.goBack();
  await expect(whole).toBeHidden();
  await expect(card).toContainText("YP17 KRI");
  expect(page.url()).not.toMatch(/YP17|card/i);
});
