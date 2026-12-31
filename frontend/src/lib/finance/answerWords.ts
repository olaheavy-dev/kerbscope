import type { FinanceReport } from "./financeForm";
import { formatGbp } from "./typed";

// The approved sentences of docs/design-review/2026-review/finance/direction-a.html, with the API's figures in them.
// Nothing here adds, takes away or halves an amount: a figure that the API does not give has no place on the page.

export const NOT_ADVICE =
  "This is not financial advice. We check the sums. We do not say if a deal is good or bad.";
export const LOSE_THE_RIGHT =
  "You lose this right if the finance company ends the agreement first. It can do that after a default notice expires. You may then owe more, up to the full amount.";
/** Consumer Credit Act 1974, section 100(1). It has no place when nothing is left to end. */
export const SMALLER_AMOUNT = "Your agreement may set a smaller amount.";
export const CHECKING = {
  title: "Checking your figures",
  text: "The total, and the halfway point.",
};
export const FAILED = "We could not check the figures";
export const STILL_THERE = "Your figures are still in the form.";
export const CHANGED = {
  title: "You changed a figure",
  text: 'Press "Check these figures" for a new answer.',
  /** The card in the chat has no button to check with: the form is in its window. */
  cardText: 'Choose "Change the figures", then press "Check these figures".',
};
export const DIFFERENT = "The total on your agreement is different";

export const plural = (count: number | string, word: string) =>
  `${count} ${word}${Number(count) === 1 ? "" : "s"}`;

/** An amount without its sign, for a sentence that says "above" or "below" itself. */
const size = (amount: number | string) => formatGbp(Math.abs(Number(amount)));

export const wrongTitle = (count: number) =>
  `Check ${count === 1 ? "one figure" : `${count} figures`}`;

export const isAbove = (amount: number | string) => Number(amount) > 0;

/** Who pays which part of the total. Empty without a dealer contribution. */
export const whoPays = ({ dealerContributionGbp, paidByYouGbp }: FinanceReport) =>
  isAbove(dealerContributionGbp)
    ? `${formatGbp(paidByYouGbp)} from you and ${formatGbp(dealerContributionGbp)} from the dealer.`
    : "";

/** The total beside the cash price. Empty when the person typed no cash price. */
export function besideCashPrice({ aboveCashPriceGbp: above, cashPriceGbp }: FinanceReport): string {
  if (above === null || cashPriceGbp === null) return "";
  if (Number(above) === 0) return "The total is the same as the car's cash price.";
  return `The total is ${size(above)} ${isAbove(above) ? "above" : "below"} the car's cash price of ${formatGbp(cashPriceGbp)}.`;
}

/** What is paid by now. The window always says it, and the card when payments are made. */
export const paidSoFar = ({ earlyEnd }: FinanceReport) =>
  `${isAbove(earlyEnd.paymentsMade) ? "Paid so far" : "After the deposit"}: ${formatGbp(earlyEnd.paidSoFarGbp)}`;

const allPayments = (count: number | string) =>
  Number(count) === 1 ? "the monthly payment" : `all ${count} monthly payments`;

export function whenHalfway({ halfway, numberOfPayments }: FinanceReport): string {
  const { reachedWithPayment: payment, shortAfterAllPaymentsGbp } = halfway;
  if (payment === null)
    return `${formatGbp(shortAfterAllPaymentsGbp)} more than the deposit and ${allPayments(numberOfPayments)}`;
  return Number(payment) === 0
    ? "Reached with the deposit"
    : `Reached with payment ${payment} of ${numberOfPayments}`;
}

export function halfwayRule({ halfway, numberOfPayments }: FinanceReport): string {
  const { reachedWithPayment: payment, shortAfterAllPaymentsGbp } = halfway;
  if (payment === null)
    return `The deposit and ${allPayments(numberOfPayments)} stop ${formatGbp(shortAfterAllPaymentsGbp)} before it. If you end early, you may owe the rest up to half.`;
  return Number(payment) === 0
    ? "The deposit already reaches the halfway point."
    : `You reach it with payment ${payment} of ${numberOfPayments}. If you end before that, you may owe the rest up to half.`;
}

export function totalsDiffer({ printedTotal, totalPayableGbp }: FinanceReport): string {
  if (!printedTotal) return "";
  const isMore = isAbove(printedTotal.differenceGbp);
  return [
    `It says ${formatGbp(printedTotal.totalGbp)}. Our sum is ${formatGbp(totalPayableGbp)}, which is ${size(printedTotal.differenceGbp)} ${isMore ? "less" : "more"}.`,
    `${isMore ? "Look for a fee or a payment that is not in the form" : "Look for a figure that is too high in the form"}, or ask the finance company.`,
    `Half of the agreement's total is ${formatGbp(printedTotal.halfGbp)}.`,
  ].join(" ");
}
