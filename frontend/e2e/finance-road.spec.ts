import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import type { FinanceReport } from "../src/lib/finance/financeForm";
import { PCP, PCP_TYPED, STATES } from "../src/lib/finance/testing/reports";
import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing, SKY } from "./drawings";

// The two drawings of the finance card (#551). No backend runs here, so the answers are prepared. finance.spec.ts has
// the pictures of each state, and journeys/finance.spec.ts asks the real API.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const cardOf = (page: Page) => page.getByRole("article", { name: "Finance check" });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Finance offer", exact: true }).click();
});

/** An answer with these amounts. The form keeps its own: only the drawing is of interest here. */
function agreement(
  deposit: number,
  monthly: number,
  balloon: number,
  fee: number,
  paid: number,
): FinanceReport {
  return {
    ...PCP,
    depositWithContributionGbp: deposit,
    totalMonthlyPaymentsGbp: monthly,
    balloonPaymentGbp: balloon,
    feeAtEndGbp: fee,
    totalPayableGbp: deposit + monthly + balloon + fee,
    earlyEnd: { ...PCP.earlyEnd, paidSoFarGbp: paid },
  };
}

const ROADS: Record<string, { report: FinanceReport; signs: string[] }> = {
  "a PCP deal": { report: PCP, signs: ["deposit", "monthly", "end"] },
  "missed payments": {
    report: STATES["missed-payments"].report,
    signs: ["deposit", "monthly", "end"],
  },
  "all paid": { report: STATES["all-paid"].report, signs: ["deposit", "monthly"] },
  "no deposit": { report: agreement(0, 9000, 4000, 10, 0), signs: ["monthly", "end"] },
  "one payment": {
    report: agreement(2000, 295, 6500, 0, 2295),
    signs: ["deposit", "monthly", "end"],
  },
  "a part without room for its sign": {
    report: agreement(600, 400, 9000, 0, 600),
    signs: ["deposit", "end"],
  },
  "a deposit of £1": { report: agreement(1, 9000, 0, 0, 1), signs: ["monthly"] },
  "a large fee": {
    report: agreement(500, 3000, 0, 900, 2000),
    signs: ["deposit", "monthly", "end"],
  },
  "an amount of six figures": {
    report: agreement(100_000, 250_000, 20_000, 0, 340_000),
    signs: ["deposit", "monthly", "end"],
  },
};

async function check(page: Page, report: FinanceReport) {
  await page.route("**/api/v1/finance/check", (route) => route.fulfill({ json: report }));
  const card = cardOf(page);
  await card.getByRole("button", { name: "Type in the figures" }).click();
  const form = page.getByRole("dialog", { name: "Check a finance offer" });
  for (const [label, value] of Object.entries(PCP_TYPED))
    await form.getByLabel(label, { exact: true }).fill(value);
  await form.getByRole("button", { name: "Check these figures" }).click();
  await form.getByRole("button", { name: "Close" }).click();
  await expect(card.locator("[data-road]")).toBeVisible();
}

interface Box {
  name: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const boxes = (parts: Locator) =>
  parts.evaluateAll((all) =>
    all.map((part): Box => {
      const { left, right, top, bottom } = part.getBoundingClientRect();
      const { sign, stretch } = (part as HTMLElement).dataset;
      return { name: sign ?? stretch ?? "", left, right, top, bottom };
    }),
  );
const touch = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** No two signs touch, with their posts, and the car touches none of them. */
function expectClear(signs: Box[], car: Box, at: string) {
  signs.forEach((sign, index) => {
    expect(touch(sign, car), `${at}: the car and sign ${index}`).toBe(false);
    for (const next of signs.slice(index + 1))
      expect(sign.right, `${at}: two signs`).toBeLessThanOrEqual(next.left);
  });
}

test("the card before a check has a whole drawing at every size", async ({ page }) => {
  const card = cardOf(page);
  const start = card.getByRole("button", { name: "Type in the figures" });
  await atEachSize(page, async (at) => {
    const drawing = card.locator("[data-drawing]");
    await expectWholeDrawing(drawing, 15, at);
    await expectNoSidewaysScroll(page, at);
    expect((await start.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
    const [car] = await boxes(drawing.locator("svg:visible [data-car]"));
    expectClear(await boxes(drawing.locator("svg:visible [data-sign]")), car!, at);
  });
  await page.emulateMedia({ forcedColors: "active" });
  await expect(card.locator("[data-drawing]")).toHaveCSS("background-color", SKY);
  await expect(start).toBeVisible();
});

for (const [name, { report, signs }] of Object.entries(ROADS))
  test(`the road has true lengths and nothing covers a sign: ${name}`, async ({ page }) => {
    await check(page, report);
    const card = cardOf(page);
    const road = card.locator("[data-road]");
    const total = Number(report.totalPayableGbp);
    const paid = Number(report.earlyEnd.paidSoFarGbp) / total;
    const amounts: Record<string, number> = {
      deposit: Number(report.depositWithContributionGbp),
      monthly: Number(report.totalMonthlyPaymentsGbp),
      end: Number(report.balloonPaymentGbp) + Number(report.feeAtEndGbp),
    };

    await atEachSize(page, async (at) => {
      await expectNoSidewaysScroll(page, at);
      const [panel] = await boxes(road);
      const parts = await boxes(road.locator("[data-stretch]"));
      const start = parts[0]!.left;
      const length = parts.at(-1)!.right - start;
      let from = start;
      for (const part of parts) {
        expect(Math.abs(part.left - from), `${at}: start of ${part.name}`).toBeLessThan(0.6);
        const width = (amounts[part.name]! / total) * length;
        expect(Math.abs(part.right - part.left - width), `${at}: ${part.name}`).toBeLessThan(0.6);
        from = part.right;
      }

      const stands = await boxes(road.locator("[data-sign]"));
      expect(
        stands.map((sign) => sign.name),
        at,
      ).toEqual(signs);
      const [car] = await boxes(road.locator("[data-car]"));
      expectClear(stands, car!, at);
      // The pale wheels do not melt into the white part of the road.
      const gap = parts[0]!.top - car!.bottom;
      expect(gap, `${at}: the car above the road`).toBeGreaterThanOrEqual(1);
      expect(gap, `${at}: the car above the road`).toBeLessThanOrEqual(3);
      for (const sign of stands) {
        const part = parts.find((each) => each.name === sign.name)!;
        const middle = (sign.left + sign.right) / 2;
        expect(middle, `${at}: the post of ${sign.name}`).toBeGreaterThanOrEqual(part.left);
        expect(middle, `${at}: the post of ${sign.name}`).toBeLessThanOrEqual(part.right);
      }
      const whole = [...stands, car!, ...(await boxes(road.locator("[data-halfway]")))];
      for (const each of whole) {
        expect(each.left, at).toBeGreaterThanOrEqual(panel!.left);
        expect(each.right, at).toBeLessThanOrEqual(panel!.right);
        expect(each.top, at).toBeGreaterThanOrEqual(panel!.top);
        expect(each.bottom, at).toBeLessThanOrEqual(panel!.bottom);
      }
      // The end of the white part is under the car, so colour is not the only sign.
      expect(car!.left, at).toBeLessThanOrEqual(start + paid * length + 0.6);
      expect(car!.right, at).toBeGreaterThanOrEqual(start + paid * length - 0.6);
    });
  });

test("the road is easy to use and read, and keeps its own colours", async ({ page }) => {
  await check(page, PCP);
  const card = cardOf(page);
  for (const [width, size] of [
    [390, "100%"],
    [390, "200%"],
    [320, "200%"],
  ] as const) {
    await page.setViewportSize({ width, height: 1600 });
    await page.evaluate((fontSize) => {
      document.documentElement.style.fontSize = fontSize;
    }, size);
    await card.getByRole("button", { name: "View details" }).scrollIntoViewIfNeeded();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations).toEqual([]);
    for (const button of await card.locator("button:not(dialog *)").all())
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const moving = await card
    .locator("[data-road]")
    .evaluate(
      (road) =>
        road.getAnimations({ subtree: true }).length +
        [...road.querySelectorAll("*")].filter(
          (part) => getComputedStyle(part).transitionDuration !== "0s",
        ).length,
    );
  expect(moving, "nothing in the drawing moves").toBe(0);
  await page.emulateMedia({ forcedColors: "active" });
  await expect(card.locator("[data-road]")).toHaveCSS("background-color", SKY);
});
