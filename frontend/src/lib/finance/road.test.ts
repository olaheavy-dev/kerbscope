import { describe, expect, it } from "vitest";

import type { FinanceReport } from "@/lib/finance/financeForm";
import { layRoad, NARROWEST_ROAD, POST_WIDTH, SIGN_GAP, SIGN_WIDTH } from "@/lib/finance/road";
import { HP, PCP, STATES } from "@/lib/finance/testing/reports";

/** An answer with these amounts. The sum is made here only because no API runs in this test. */
function agreement({
  deposit = 0,
  monthly = 0,
  balloon = 0,
  fee = 0,
  paid = deposit,
}: Partial<Record<"deposit" | "monthly" | "balloon" | "fee" | "paid", number>>): FinanceReport {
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

const px = (percent: number) => (percent / 100) * NARROWEST_ROAD;
const names = (report: FinanceReport) => layRoad(report).parts.map(({ name }) => name);
const signs = (report: FinanceReport) =>
  layRoad(report)
    .parts.filter(({ signAt }) => signAt !== null)
    .map(({ name }) => name);

/** What must be true of every road, on the narrowest screen. Wider ones only have more room. */
function expectFair(report: FinanceReport) {
  const { parts, paid } = layRoad(report);
  const total = Number(report.totalPayableGbp);
  const amounts = {
    deposit: Number(report.depositWithContributionGbp),
    monthly: Number(report.totalMonthlyPaymentsGbp),
    end: Number(report.balloonPaymentGbp) + Number(report.feeAtEndGbp),
  };
  let from = 0;
  for (const part of parts) {
    expect(part.share).toBeCloseTo((amounts[part.name] / total) * 100, 6);
    expect(part.from).toBeCloseTo(from, 6);
    from += part.share;
  }
  expect(from).toBeCloseTo(100, 6);
  expect(paid).toBeGreaterThanOrEqual(0);
  expect(paid).toBeLessThanOrEqual(100);

  const shown = parts.filter(({ signAt }) => signAt !== null);
  expect(shown.length).toBeGreaterThan(0);
  for (const { signAt, from: start, share } of shown) {
    expect(px(signAt! - start)).toBeGreaterThanOrEqual(POST_WIDTH / 2 - 1e-6);
    expect(px(start + share - signAt!)).toBeGreaterThanOrEqual(POST_WIDTH / 2 - 1e-6);
  }
  shown.slice(1).forEach(({ signAt }, index) => {
    expect(px(signAt! - shown[index]!.signAt!)).toBeGreaterThanOrEqual(
      SIGN_WIDTH + SIGN_GAP - 1e-6,
    );
  });
}

describe("the agreement as a road", () => {
  it("gives each part the length of its amount, and its sign the middle", () => {
    const { parts } = layRoad(PCP);
    expect(parts.map(({ name }) => name)).toEqual(["deposit", "monthly", "end"]);
    expect(parts.map(({ share }) => share.toFixed(1))).toEqual(["10.8", "61.1", "28.1"]);
    for (const { from, share, signAt } of parts) expect(signAt).toBeCloseTo(from + share / 2, 6);
  });

  it("counts the dealer's contribution in the deposit", () => {
    expect(layRoad(PCP).parts[0]!.share).toBeCloseTo((2500 / 23170) * 100, 6);
  });

  it.each([
    ["no deposit", { monthly: 9000, balloon: 4000 }, ["monthly", "end"]],
    ["no final payment", { deposit: 900, monthly: 9000 }, ["deposit", "monthly"]],
    ["only monthly payments", { monthly: 9000 }, ["monthly"]],
  ])("has no part without an amount: %s", (_, amounts, expected) => {
    expect(names(agreement(amounts))).toEqual(expected);
    expect(signs(agreement(amounts))).toEqual(expected);
  });

  it("gives no sign to a part that is narrower than a post, and keeps its length true", () => {
    expect(names(HP)).toEqual(["deposit", "monthly", "end"]);
    expect(signs(HP)).toEqual(["deposit", "monthly"]);
    expect(layRoad(HP).parts[2]!.share).toBeCloseTo((10 / 16630) * 100, 6);
  });

  it("moves a sign that would touch another one, and keeps its post on its own part", () => {
    const one = agreement({ deposit: 2000, monthly: 295, balloon: 6500 });
    expect(signs(one)).toEqual(["deposit", "monthly", "end"]);
    const [deposit] = layRoad(one).parts;
    expect(deposit!.signAt).toBeLessThan(deposit!.share / 2);
    expectFair(one);
  });

  it("takes the sign of the shortest part away when there is no room for all", () => {
    const crowded = agreement({ deposit: 600, monthly: 400, balloon: 9000 });
    expect(signs(crowded)).toEqual(["deposit", "end"]);
  });

  it("takes away no more signs than it must, also when two parts are as short", () => {
    const twins = agreement({ deposit: 10_000, monthly: 400, balloon: 400 });
    expect(signs(twins)).toEqual(["deposit", "end"]);
  });

  it("knows an end that is only a fee", () => {
    expect(layRoad(agreement({ monthly: 500, fee: 500 })).parts[1]!.isOnlyAFee).toBe(true);
    expect(layRoad(PCP).parts[2]!.isOnlyAFee).toBe(false);
  });

  it.each([
    ["nothing yet", agreement({ monthly: 1200 }), 0],
    ["all of it", agreement({ deposit: 200, monthly: 1000, paid: 1200 }), 100],
    ["more than the total", agreement({ monthly: 1000, paid: 1300 }), 100],
    ["22 made and 2 missed", STATES["missed-payments"].report, (8990 / 23170) * 100],
    ["no total", agreement({}), 0],
  ])("says how much is paid: %s", (_, report, expected) => {
    expect(layRoad(report).paid).toBeCloseTo(expected, 6);
  });

  it("has no parts without a total", () => {
    expect(layRoad(agreement({})).parts).toEqual([]);
  });

  it("is fair for amounts of every size", () => {
    const sizes = [0, 0.01, 1, 40, 150, 295, 900, 2500, 14_160, 250_000];
    let roads = 0;
    for (const deposit of sizes)
      for (const monthly of sizes.slice(1))
        for (const balloon of sizes)
          for (const fee of [0, 10, 900]) {
            const total = deposit + monthly + balloon + fee;
            expectFair(
              agreement({ deposit, monthly, balloon, fee, paid: (total * (roads % 12)) / 10 }),
            );
            roads++;
          }
    expect(roads).toBe(2700);
  });
});
