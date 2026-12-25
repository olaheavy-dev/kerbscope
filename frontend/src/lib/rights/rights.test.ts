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
  expect([answer.headline, ...answer.statements.map(written)]).toMatchSnapshot();
});

it("the private sale, the limits, the stages and the law's words", () => {
  expect({
    privateSale: [PRIVATE_SALE.headline, ...PRIVATE_SALE.statements.map(written)],
    limits: LIMITS.map(written),
    stages: STAGES.map((stage) => `${stage.name}: ${written(stage)}`),
    law: LAW_WORDS,
  }).toMatchSnapshot();
});
