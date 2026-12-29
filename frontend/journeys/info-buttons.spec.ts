import { expect, type Locator, type Page, test } from "@playwright/test";

import { originFor, ports } from "../browser-ports";
import type { VehicleAuditResponse } from "../src/lib/vehicles/auditClient";
import { formatDate } from "../src/lib/vehicles/dates";
import { carRecall } from "../src/lib/vehicles/recalls";

// A visitor opens an explanation (#374), and every sample car keeps its facts on the recalls card.

const flat = (text: string) => text.replace(/\s+/g, " ");
const read = async (part: Locator) => flat(await part.innerText());

async function sampleCars(page: Page): Promise<string[]> {
  const reply = await page.request.get(`${originFor(ports.api)}/v1/vehicles/sample-cars`);
  const plates = JSON.stringify(await reply.json()).match(/[A-Z]{2}\d{2} ?[A-Z]{3}/g) ?? [];
  expect(new Set(plates).size).toBeGreaterThan(8);
  return [...new Set(plates)];
}

/** Asks for the recalls of a car, and gives back the card and the records behind it. */
async function openRecalls(page: Page, plate: string) {
  await page.goto("/");
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  const answered = page.waitForResponse((reply) => reply.url().endsWith("/vehicles/audit"));
  await page.getByLabel(/number plate$/).fill(plate);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const audit = (await (await answered).json()) as VehicleAuditResponse;
  await page.getByRole("button", { name: "Safety recalls" }).click();
  const card = page.getByRole("article", { name: /^Recalls for/ });
  await expect(card).toBeVisible();
  return { card, audit };
}

test("a visitor asks what a dealer is, reads it, and goes on with the questions", async ({
  page,
}) => {
  await page.goto("/rights");
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const window = page.getByRole("dialog");
  await expect(window.getByText("Anyone who sells cars as a business.")).toBeVisible();
  await window.getByRole("button", { name: "About dealers" }).click();
  const words = window.getByText(
    "A dealer is anyone who sells cars as a business, even from home or online, and even if the advert says private.",
  );
  await expect(words).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(words).toBeHidden();
  await window.getByLabel("A dealer", { exact: true }).check();
  // The time limits start closed, and one press opens each of them.
  const limit = window.getByText("You can return a faulty car and get all your money back.");
  await expect(limit).toBeHidden();
  await window.getByText("The first 30 days").click();
  await expect(limit).toBeVisible();
});

test("every sample car keeps every fact about recalls, in view or one press away", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const states = new Set<string>();
  let dangers = 0;
  for (const plate of await sampleCars(page)) {
    const { card, audit } = await openRecalls(page, plate);
    const state = carRecall(audit);
    states.add(state);
    const items = audit.modelRecalls?.items ?? [];
    const shown = await read(card);
    expect(shown, plate).toContain("Sample data, not a real car.");
    expect(shown, plate).toContain("GOV.UK");
    if (items.length === 0) continue;

    if (state !== "to-fix") {
      expect(shown, plate).toContain("Each one covers only some cars");
      expect(shown, plate).toMatch(/one may be missing/i);
      expect(shown, plate).toContain(formatDate(audit.modelRecalls!.readOn!));
      for (const { saysDoNotDrive, defect } of items) {
        expect(shown.includes(flat(defect)), `${plate}: ${defect}`).toBe(saysDoNotDrive);
        if (saysDoNotDrive) dangers += 1;
      }
      expect(shown.includes("DVSA's record says: do not drive"), plate).toBe(
        items.some(({ saysDoNotDrive }) => saysDoNotDrive),
      );
      await card.getByRole("button", { name: "How we match recalls" }).click();
      const words = card.getByText(/^We match the car's model and build dates/);
      await expect(words).toBeVisible();
      await expect(words).not.toHaveText(/do not drive|sample|\d/i);
      await page.keyboard.press("Escape");
    } else if (items.some(({ saysDoNotDrive }) => saysDoNotDrive)) {
      expect(shown, plate).toContain("DVSA's record says: do not drive");
    }

    await card.getByRole("button", { name: `View details (${items.length})` }).click();
    const all = await read(page.getByRole("dialog"));
    for (const { defect, remedy, number, launchedOn, vehicleCount } of items) {
      for (const fact of [
        defect,
        remedy ?? "",
        `Number ${number}`,
        formatDate(launchedOn),
        vehicleCount ? vehicleCount.toLocaleString("en-GB") : "",
      ]) {
        expect(all, `${plate}: ${number}`).toContain(flat(fact));
      }
    }
    expect(all, plate).toContain("The faults and fixes are in DVSA's own words");
    await expect(
      page.getByRole("dialog").getByRole("button", { name: "How we match recalls" }),
    ).toBeVisible();
  }
  expect([...states].sort()).toEqual(expect.arrayContaining(["none", "not-said", "to-fix"]));
  expect(dangers).toBeGreaterThan(0);
});
