import { expect, type Locator, type Page, test } from "@playwright/test";
import { originFor, ports } from "../browser-ports";
import type { VehicleAuditResponse } from "../src/lib/vehicles/auditClient";
import { latestFaults } from "../src/lib/vehicles/faults";

import { openWindow } from "./sample-car";

// Each thing stands once (#373). These run over every made-up car, so a new one is checked too.

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** How often some words stand in a text, on any number of lines. */
const times = (text: string, words: string) => {
  const flat = (value: string) => value.replace(/\s+/g, " ").toLowerCase();
  return flat(text).split(flat(words)).length - 1;
};

async function samplePlates(page: Page): Promise<string[]> {
  const reply = await page.request.get(`${originFor(ports.api)}/v1/vehicles/sample-cars`);
  const plates = JSON.stringify(await reply.json()).match(/[A-Z]{2}\d{2} ?[A-Z]{3}/g) ?? [];
  expect(new Set(plates).size).toBeGreaterThan(8);
  return [...new Set(plates)];
}

/** Each row that opens is easy to press, and the keyboard opens and closes it. */
async function rowsWork(box: Locator, what: string) {
  const rows = box.locator("details > summary:visible");
  const count = await rows.count();
  expect(count, what).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const row = rows.nth(i);
    const name = `${what}: ${await row.innerText()}`;
    expect((await row.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
    const isOpen = () => row.evaluate((node) => (node.parentElement as HTMLDetailsElement).open);
    const before = await isOpen();
    await row.focus();
    await row.press("Enter");
    expect(await isOpen(), name).toBe(!before);
    await row.press("Enter");
    expect(await isOpen(), name).toBe(before);
  }
}

/** Nothing sticks out of the window and makes it scroll to the side. */
const fits = async (box: Locator) =>
  expect(
    await box.locator("[data-scroller]").evaluate((scroller) => {
      if (scroller.scrollWidth <= scroller.clientWidth) return [];
      const edge = scroller.getBoundingClientRect().left + scroller.clientWidth;
      return [...scroller.querySelectorAll("*")]
        .filter((one) => one.getBoundingClientRect().right > edge + 1)
        .map((one) => `${one.tagName} ${one.textContent.slice(0, 60)}`);
    }),
  ).toEqual([]);

test("the car window gives each MOT fault in full once, for every sample car", async ({ page }) => {
  test.setTimeout(120_000);
  let faults = 0;
  for (const plate of await samplePlates(page)) {
    const answered = page.waitForResponse((reply) => reply.url().endsWith("/vehicles/audit"));
    const window = await openWindow(page, plate);
    const audit = (await (await answered).json()) as VehicleAuditResponse;
    const shown = await window.innerText();
    for (const { text, name } of latestFaults(audit.motHistory)) {
      faults += 1;
      expect(times(shown, text), `${plate}: ${text}`).toBe(1);
      expect(times(shown, name), `${plate}: ${name}`).toBeGreaterThan(1);
    }
    // Always in view.
    for (const words of [
      "Sample data, not a real car.",
      "What we did not check",
      "Outstanding finance",
      "Stolen or written off",
    ]) {
      expect(times(shown, words), `${plate}: ${words}`).toBe(1);
    }
    const mustNotDrive = /Do not drive it/.test(shown);
    expect(mustNotDrive || shown.includes("You are insured to drive it"), plate).toBe(true);
    if (plate.startsWith("BD18")) expect(shown).toContain("before anyone drives it");
  }
  expect(faults).toBeGreaterThan(4);
});

test("the MOT answer writes no raw record, and names each source once, for every sample car", async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const plate of await samplePlates(page)) {
    const answered = page.waitForResponse((reply) => reply.url().endsWith("/vehicles/audit"));
    await page.goto("/");
    await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
    await page.getByLabel(/number plate$/).fill(plate);
    await page.getByRole("button", { name: "Check", exact: true }).click();
    const audit = (await (await answered).json()) as VehicleAuditResponse;
    await page.getByRole("textbox", { name: /number plate$/ }).fill("What did the last MOT find?");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await page
      .getByTestId("chat-turn")
      .last()
      .getByRole("button", { name: "Car history and MOT" })
      .click();
    const answer = page.getByRole("article", { name: "Answer" });
    await expect(answer).toBeVisible();
    const shown = await answer.innerText();
    expect(shown, plate).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(shown, plate).not.toContain(audit.vehicle.make);
    for (const words of ["from DVSA", "from DVLA", "Sample data, not a real car."]) {
      if (words === "from DVSA" && audit.motHistory.length === 0) continue;
      expect(times(shown, words), `${plate}: ${words}`).toBe(1);
    }
    for (const { text } of latestFaults(audit.motHistory)) {
      expect(times(shown, text), `${plate}: ${text}`).toBe(1);
    }
  }
});

for (const size of ["usual", "double"] as const) {
  test(`every closed row works with the keyboard on a small phone, with text of ${size} size`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const setText = () =>
      page.evaluate(
        (zoom) => {
          document.documentElement.style.fontSize = zoom;
        },
        size === "double" ? "200%" : "",
      );

    const car = await openWindow(page, "YP17 KRI");
    await setText();
    await rowsWork(car, "car window");
    await fits(car);

    await page.goto("/rights");
    await page.getByRole("button", { name: "Answer four questions" }).click();
    const rights = page.getByRole("dialog");
    await rights.getByLabel("A dealer", { exact: true }).check();
    await rights.getByLabel("When did you get the car?").fill(daysAgo(10));
    await rights.getByLabel("When did you first notice the fault?").fill(daysAgo(5));
    await rights.getByLabel("Credit card").check();
    await rights.getByRole("button", { name: "Check your rights" }).click();
    await expect(rights.getByRole("region", { name: "Your answers" })).toBeVisible();
    await setText();
    await rowsWork(rights, "rights window");
    await fits(rights);
  });
}
