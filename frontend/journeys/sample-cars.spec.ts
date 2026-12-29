import { expect, test } from "@playwright/test";
import { originFor, ports } from "../browser-ports";

import { check, openWindow } from "./sample-car";

// One made-up car for each kind of answer. Their dates move with the clock, so no date is named here.
const CARS = [
  {
    plate: "YP17KRI",
    name: /Ford Fiesta/,
    answer: "Worth a look, but ask about 2 things from the last MOT",
    also: ["When you talk about the price", "MOT is valid"],
  },
  {
    plate: "LD21VWI",
    name: /Volkswagen Golf/,
    answer: "Nothing worrying on its records",
    also: [
      "No mileage drop found",
      /^The tax does not come with the car/,
      /^The next MOT is due by /,
    ],
  },
  {
    plate: "MK15CLI",
    name: /Vauxhall Corsa/,
    answer: "Walk away unless the seller can explain the mileage",
    also: [
      "The mileage went down",
      "Does not meet the ULEZ standard",
      /^On the failed test on 18 June /,
      "Nearside rear sill corroded within 30cm of suspension mounting",
      /^What was done to the car between the failed MOT on 18 June .* and the pass on 20 June /,
    ],
  },
  {
    plate: "BD18KMI",
    name: /Vauxhall Astra/,
    answer: "Do not buy it until the MOT faults are fixed",
    also: ["Offside front brake hose damaged and likely to fail", "The MOT is not valid"],
  },
  {
    plate: "SF14HTI",
    name: /Volkswagen Polo/,
    answer: "Ask for a new MOT before you buy",
    also: ["The MOT is not valid", "Off the road (SORN)"],
  },
  {
    plate: "NK25ZTI",
    name: /Kia Picanto/,
    answer: "Nothing worrying found, but we could not check everything",
    also: ["There are no MOT tests on record for this car."],
    firstMot:
      /The first MOT is due in June 20\d\d in England, Scotland and Wales\. We worked this out/,
  },
  {
    plate: "KT26ZZI",
    name: /Toyota Yaris/,
    answer: "Nothing worrying found, but we could not check everything",
    also: ["There are no MOT tests on record for this car."],
    firstMot: /^DVSA gives 15 June 20\d\d as the first MOT due date\.$/,
  },
  {
    plate: "WN16VDI",
    name: /Ford Transit Custom/,
    answer: "Ask for the safety recall to be fixed before you buy",
    also: [
      "Shown as: Van",
      "Offside rear tyre worn close to legal limit",
      "DVSA's record shows a safety recall that still needs fixing.",
    ],
  },
  {
    plate: "LB20EVI",
    name: /Nissan Leaf/,
    answer: "Nothing worrying on its records",
    also: ["Zero-emission electric vehicle is ULEZ exempt."],
  },
];

test("every sample car has a journey, and no live service is used", async ({ request }) => {
  const health = await request.get(`${originFor(ports.api)}/health/live`);
  expect((await health.json()).providers).toEqual({ dvla: "mock", dvsa: "mock" });

  const assistant = await request.get(`${originFor(ports.api)}/v1/assistant/harness`);
  expect((await assistant.json()).llmConfigured).toBe(false);

  const samples = await request.get("/api/v1/vehicles/sample-cars");
  const plates: string[] = (await samples.json()).plates;
  expect(plates.map((plate) => plate.replace(" ", "")).sort()).toEqual(
    CARS.map(({ plate }) => plate).sort(),
  );
});

for (const { plate, name, answer, also, firstMot } of CARS) {
  test(`${plate}: ${answer}`, async ({ page }) => {
    // The result names the plate as the records write it, with its space.
    const spaced = `${plate.slice(0, 4)} ${plate.slice(4)}`;
    const card = await check(page, spaced);
    await expect(card).toContainText(name);
    await expect(card.getByRole("heading", { name: answer })).toBeVisible();
    await expect(card).toContainText("Sample data, not a real car.");
    await card.getByRole("button", { name: /^View details/ }).click();
    for (const text of also) await expect(page.getByText(text).first()).toBeVisible();

    const car = page.getByRole("dialog").getByRole("region", { name: "The car", exact: true });
    if (plate === "NK25ZTI") {
      await expect(car.getByTestId("stage-visual-hero-cutout")).toHaveAttribute(
        "data-model-key",
        "generic",
      );
      await expect(car.getByRole("button", { name: /^Inspect MOT defect/ })).toHaveCount(0);
    }
    if (plate === "YP17KRI") {
      await expect(
        car.getByRole("button", { name: /^Inspect MOT defect .*front brake disc/ }),
      ).toBeVisible();
      // The line ends at the hub even if another marker pushes the number aside.
      await expect(car.locator('line[x1="50.5"][y1="82"]')).toHaveCount(1);
    }

    if (firstMot) {
      const summary = page.locator("summary").filter({ hasText: "Before the next MOT" });
      await expect(summary.getByText(firstMot)).toBeVisible();
    }

    // The rule for a first MOT is only for a car that has had none.
    await page.getByRole("heading", { name: "Before the next MOT" }).click();
    await expect(page.getByRole("link", { name: "What an MOT checks, on GOV.UK" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: "When a car needs its first MOT, on GOV.UK" }),
    ).toHaveCount(firstMot ? 1 : 0);
  });
}

test("a buyer can switch to a realistic saloon and see the sample MOT items", async ({ page }) => {
  test.slow();
  await openWindow(page, "YP17 KRI");
  await page.getByText("Change the shape").click();
  await page.getByRole("button", { name: "Saloon", exact: true }).click();
  await page.getByRole("button", { name: "View in 3D" }).click();
  await expect(page.getByText(/Sport Sedan/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^MOT item 1,/ })).toBeVisible({ timeout: 20000 });
});

test("a buyer can inspect the sample van’s rear tyre and switch to an estate", async ({ page }) => {
  test.slow();
  await openWindow(page, "WN16 VDI");
  await page.getByRole("button", { name: "View in 3D" }).click();
  const tyre = page.getByRole("button", { name: /^MOT item .*Offside rear tyre worn/ });
  await expect(tyre).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("link", { name: "Tevy" })).toBeVisible();
  await tyre.click();
  await page.getByText("Change the shape").click();
  await page.getByRole("button", { name: "Estate", exact: true }).click();
  await expect(page.getByText(/A general estate/)).toBeVisible();
  await expect(page.getByText(/Sport Sedan/)).toBeVisible();
  await expect(tyre).toBeVisible({ timeout: 20000 });
});
