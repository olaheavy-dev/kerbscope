import { expect, it } from "vitest";

import { LAW_WORDS, LIMITS, PRIVATE_SALE, STAGES, type Statement, rightsAnswer } from "./rights";
import type { PaymentMethod } from "./rightsForm";

const written = ({ text, sources }: Statement) =>
  `${text} [${sources.map(({ name, href }) => `${name}: ${href.replace("https://www.legislation.gov.uk/", "")}`).join("; ")}]`;

// These words tell people their legal rights. Each was checked against legislation.gov.uk on
// 25 December 2026. When this fails, check the new words against the law before you accept them.
it.each(
  STAGES.flatMap(({ tier }) =>
    (["Cash", "CreditCard", "HpFinance", "PcpFinance"] satisfies PaymentMethod[]).map(
      (payment) => [tier, payment] as const,
    ),
  ),
)("%s, paid by %s: the whole answer", (tier, payment) => {
  const report = {
    tier,
    daysSincePurchase: 0,
    daysRemainingInCurrentWindow: 0,
    creditCardLiability: null,
    statutoryCitation: "",
    summary: "",
    lastDayToReject: "2020-04-09",
    lastDayOfSixMonths: "2020-09-09",
  };
  const answer = rightsAnswer(report, "2020-03-10", payment, "2025-03-11")!;
  // The page puts what a card company or a bank may owe in a row of its own. The words are the same.
  const all = [...answer.statements, ...(answer.payment?.statements ?? [])];
  expect([answer.headline, ...all.map(written)]).toMatchSnapshot();
});

it("the private sale, the limits, the stages and the law's words", () => {
  expect({
    privateSale: [PRIVATE_SALE.headline, ...PRIVATE_SALE.statements.map(written)],
    limits: LIMITS.map(written),
    stages: STAGES.map((stage) => `${stage.name}: ${written(stage)}`),
    law: LAW_WORDS,
  }).toMatchSnapshot();
});

it.each([
  ["CreditCard", /more than £100 and not more than £30,000/, "ukpga/1974/39/section/75"],
  ["CreditCard", /even if you paid only the deposit/, "ukpga/1974/39/section/75"],
  ["CreditCard", /not for a charge card/, "ukpga/1974/39/section/75"],
  ["CreditCard", /such as PayPal/, "ukpga/1974/39/section/75"],
  ["CreditCard", /what the dealer told you.*whatever the price/, "ukpga/1974/39/section/56"],
  ["CreditCard", /chargeback soon.*about 120 days/, "financial-ombudsman.org.uk"],
  ["Cash", /chargeback soon.*about 120 days/, "financial-ombudsman.org.uk"],
  ["Cash", /dealer arranged a loan/, "ukpga/1974/39/section/75"],
  ["Cash", /does not cover a debit card/, "ukpga/1974/39/section/75"],
  ["PcpFinance", /as if the finance company said it too/, "ukpga/1974/39/section/56"],
] as const)("paid by %s: says %s, with its source", (payment, words, law) => {
  const report = {
    tier: "ShortTermRightToReject" as const,
    daysSincePurchase: 0,
    daysRemainingInCurrentWindow: 0,
    creditCardLiability: null,
    statutoryCitation: "",
    summary: "",
    lastDayToReject: "2026-04-09",
    lastDayOfSixMonths: "2026-09-09",
  };
  const answer = rightsAnswer(report, "2026-03-10", payment, "2026-03-11")!;
  const isRow = payment === "CreditCard" || payment === "Cash";
  expect(Boolean(answer.payment)).toBe(isRow);
  const statement = (answer.payment ?? answer).statements.find(({ text }) => words.test(text))!;
  expect(statement.sources[0]!.href).toContain(law);
});

it.each(["CreditCard", "Cash"] as const)(
  "paid by %s: the deadline is never out of sight",
  (payment) => {
    const { hint, isOpen } = rightsAnswer(
      {
        tier: "ShortTermRightToReject",
        daysSincePurchase: 0,
        daysRemainingInCurrentWindow: 0,
        creditCardLiability: null,
        statutoryCitation: "",
        summary: "",
        lastDayToReject: "2026-04-09",
        lastDayOfSixMonths: "2026-09-09",
      },
      "2026-03-10",
      payment,
      "2026-03-11",
    )!.payment!;
    expect(isOpen || hint.includes("A chargeback has a time limit.")).toBe(true);
  },
);

it("does not give a private buyer a dealer answer even if the response contains dates", () => {
  const report = {
    tier: "PrivateSaleExcluded" as const,
    daysSincePurchase: 1,
    daysRemainingInCurrentWindow: 0,
    creditCardLiability: null,
    statutoryCitation: "",
    summary: "",
    lastDayToReject: "2020-04-09",
    lastDayOfSixMonths: "2020-09-09",
  };
  expect(rightsAnswer(report, "2020-03-10", "Cash", "2020-03-11")).toBeNull();
});
