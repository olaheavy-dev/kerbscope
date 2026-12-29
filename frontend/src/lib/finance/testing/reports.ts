import type { FinanceReport } from "@/lib/finance/financeForm";

// Answers of the real API for the worked examples of docs/design-review/2026-review/finance/NOTES.md, for tests
// that have no API. backend FinanceCheckTests.cs and journeys/finance.spec.ts hold the API to the same figures.

type Typed = Partial<Record<string, string>>;

/** Example 1, by the label of each field. */
export const PCP_TYPED = {
  Deposit: "2,000",
  "Dealer contribution (optional)": "500",
  "Monthly payment": "295",
  "Number of monthly payments": "48",
  "Final balloon payment": "6,500",
  "Fee at the end (optional)": "10",
  "Cash price of the car": "18,000",
  "Total amount payable": "23,170",
  APR: "11.9",
} satisfies Typed;

export const PCP: FinanceReport = {
  depositGbp: 2000,
  dealerContributionGbp: 500,
  depositWithContributionGbp: 2500,
  monthlyPaymentGbp: 295,
  numberOfPayments: 48,
  totalMonthlyPaymentsGbp: 14160,
  balloonPaymentGbp: 6500,
  feeAtEndGbp: 10,
  totalPayableGbp: 23170,
  paidByYouGbp: 22670,
  cashPriceGbp: 18000,
  aboveCashPriceGbp: 5170,
  halfway: { amountGbp: 11585, reachedWithPayment: 31, shortAfterAllPaymentsGbp: 0 },
  earlyEnd: {
    paymentsStillToFallDue: true,
    paymentsMade: 0,
    paymentsMissed: 0,
    paidSoFarGbp: 2500,
    missedPaymentsGbp: 0,
    toReachHalfGbp: 9085,
    mayOweGbp: 9085,
  },
  totalIfPcpHandedBackGbp: 16660,
  printedTotal: { totalGbp: 23170, differenceGbp: 0, halfGbp: 11585 },
};

export const HP_TYPED = {
  Deposit: "1,500",
  "Monthly payment": "315",
  "Number of monthly payments": "48",
  "Final balloon payment": "0",
  "Fee at the end (optional)": "10",
  "Cash price of the car": "14,000",
  "Total amount payable": "16,630",
  APR: "10.1",
} satisfies Typed;

export const HP: FinanceReport = {
  ...PCP,
  depositGbp: 1500,
  dealerContributionGbp: 0,
  depositWithContributionGbp: 1500,
  monthlyPaymentGbp: 315,
  totalMonthlyPaymentsGbp: 15120,
  balloonPaymentGbp: 0,
  totalPayableGbp: 16630,
  paidByYouGbp: 16630,
  cashPriceGbp: 14000,
  aboveCashPriceGbp: 2630,
  halfway: { amountGbp: 8315, reachedWithPayment: 22, shortAfterAllPaymentsGbp: 0 },
  earlyEnd: { ...PCP.earlyEnd, paidSoFarGbp: 1500, toReachHalfGbp: 6815, mayOweGbp: 6815 },
  totalIfPcpHandedBackGbp: null,
  printedTotal: { totalGbp: 16630, differenceGbp: 0, halfGbp: 8315 },
};

export interface State {
  typed: Typed;
  report: FinanceReport;
}

/** Every state of the design that has an answer. */
export const STATES = {
  pcp: { typed: { ...PCP_TYPED, "Extras you can refuse": "360" }, report: PCP },
  "hire-purchase": { typed: HP_TYPED, report: HP },
  "no-car-price": {
    typed: { ...PCP_TYPED, "Cash price of the car": "", "Total amount payable": "" },
    report: { ...PCP, cashPriceGbp: null, aboveCashPriceGbp: null, printedTotal: null },
  },
  "totals-differ": {
    typed: {
      ...PCP_TYPED,
      "Fee at the end (optional)": "",
      "Total amount payable": "23,420",
    },
    report: {
      ...PCP,
      feeAtEndGbp: 0,
      totalPayableGbp: 23160,
      paidByYouGbp: 22660,
      aboveCashPriceGbp: 5160,
      halfway: { ...PCP.halfway, amountGbp: 11580 },
      earlyEnd: { ...PCP.earlyEnd, toReachHalfGbp: 9080, mayOweGbp: 9080 },
      printedTotal: { totalGbp: 23420, differenceGbp: 260, halfGbp: 11710 },
    },
  },
  "halfway-reached": {
    typed: { ...PCP_TYPED, "Monthly payments made": "31", "Monthly payments missed": "0" },
    report: {
      ...PCP,
      earlyEnd: {
        ...PCP.earlyEnd,
        paymentsMade: 31,
        paidSoFarGbp: 11645,
        toReachHalfGbp: 0,
        mayOweGbp: 0,
      },
    },
  },
  "missed-payments": {
    typed: { ...PCP_TYPED, "Monthly payments made": "22", "Monthly payments missed": "2" },
    report: {
      ...PCP,
      earlyEnd: {
        paymentsStillToFallDue: true,
        paymentsMade: 22,
        paymentsMissed: 2,
        paidSoFarGbp: 8990,
        missedPaymentsGbp: 590,
        toReachHalfGbp: 2005,
        mayOweGbp: 2595,
      },
    },
  },
  "all-paid": {
    typed: { ...HP_TYPED, "Monthly payments made": "48" },
    report: {
      ...HP,
      earlyEnd: {
        paymentsStillToFallDue: false,
        paymentsMade: 48,
        paymentsMissed: 0,
        paidSoFarGbp: 16620,
        missedPaymentsGbp: 0,
        toReachHalfGbp: null,
        mayOweGbp: null,
      },
    },
  },
} satisfies Record<string, State>;
