import type { Ref } from "react";

import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import type { components } from "@/lib/api/schema";
import { formatMoney } from "@/lib/quote/money";
import type { QuoteCheckRequest } from "@/lib/quote/quoteForm";

export interface CheckedQuote {
  request: QuoteCheckRequest;
  report: components["schemas"]["QuoteCheckReport"];
}

/** The generated types allow text for a number, because .NET can read one from text. */
const pounds = (amount: number | string | null) => (amount === null ? null : Number(amount));

function describe({ request, report }: CheckedQuote) {
  const total = Number(report.totalGbp);
  const vat = Number(report.vatAmountGbp);
  if (report.result === "NoTotalGiven") {
    return { heading: `The total should be ${formatMoney(total)}`, question: null };
  }
  if (report.result === "Matches") return { heading: "The sums add up", question: null };

  // The bigger difference leads. A wrong VAT line often makes the total wrong by the same amount.
  const totalDifference = pounds(report.totalDifferenceGbp) ?? 0;
  const vatDifference = pounds(report.vatDifferenceGbp) ?? 0;
  const isTotal = Math.abs(totalDifference) >= Math.abs(vatDifference);
  const name = isTotal ? "total" : "VAT";
  const difference = isTotal ? totalDifference : vatDifference;
  const stated = Number(isTotal ? request.statedTotalGbp : request.statedVatGbp);
  return {
    heading: `The ${name} is ${formatMoney(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than it should be`,
    question: `I make the ${name} ${formatMoney(isTotal ? total : vat)}, but the quote says ${formatMoney(stated)}. Can you explain the difference?`,
  };
}

export function QuoteResult({
  quote,
  headingRef,
}: {
  quote: CheckedQuote;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { request, report } = quote;
  const { heading, question } = describe(quote);
  const isWrong = report.result === "DoesNotMatch";
  const hasRounding =
    !isWrong && [report.vatDifferenceGbp, report.totalDifferenceGbp].some((gap) => Number(gap));
  const Icon = isWrong ? ShieldAlertIcon : ShieldCheckIcon;

  const rows = [
    { name: "Before VAT", ours: report.subtotalExVatGbp },
    { name: "VAT at 20%", ours: report.vatAmountGbp, theirs: request.statedVatGbp },
    { name: "Total", ours: report.totalGbp, theirs: request.statedTotalGbp },
  ].filter(({ name }) => name === "Total" || request.vatMode !== "None");

  return (
    <section
      aria-labelledby="quote-result"
      className={`bg-bg-secondary flex flex-col gap-5 rounded-lg border-2 p-5 sm:p-6 ${isWrong ? "border-status-warning" : "border-status-success"}`}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-1 h-6 w-6 shrink-0 ${isWrong ? "text-status-warning" : "text-status-success"}`}
        />
        <h2
          ref={headingRef}
          id="quote-result"
          tabIndex={-1}
          className="text-text-primary text-2xl leading-tight font-bold text-balance outline-none"
        >
          {heading}
        </h2>
      </div>

      <table className="text-text-primary w-full text-base tabular-nums">
        <caption className="sr-only">Our sums, next to the quote</caption>
        <thead>
          <tr className="text-text-secondary text-sm">
            <td />
            <th scope="col" className="pb-2 text-right font-medium">
              Our sums
            </th>
            <th scope="col" className="pb-2 pl-3 text-right font-medium">
              The quote
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, ours, theirs }) => (
            <tr key={name} className="border-border-primary border-t last:font-bold">
              <th scope="row" className="py-2.5 text-left font-[inherit]">
                {name}
              </th>
              <td className="py-2.5 text-right">{formatMoney(Number(ours))}</td>
              <td className="py-2.5 pl-3 text-right">
                {theirs === undefined ? null : theirs === null ? (
                  <span className="text-text-secondary text-sm font-normal">Not entered</span>
                ) : (
                  formatMoney(Number(theirs))
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {hasRounding ? (
        <p className="text-text-secondary text-base leading-relaxed">
          Garages can round the VAT in different ways, so a difference of a penny or two is normal.
        </p>
      ) : null}
      {question ? (
        <div className="border-border-primary flex flex-col gap-1.5 border-t pt-4">
          <h3 className="text-text-primary text-base font-bold">What to ask the garage</h3>
          <p className="text-text-secondary text-base leading-relaxed">
            First check that every line of the quote is typed in. Then you can ask:
          </p>
          <p className="text-text-primary text-base leading-relaxed">{question}</p>
        </div>
      ) : null}
      <p className="text-text-secondary text-sm leading-relaxed">
        This checks the sums only. It does not say if the work is needed or if the price is fair.
      </p>
    </section>
  );
}
