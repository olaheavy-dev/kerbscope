import { type Ref, useId } from "react";

import { ShieldAlertIcon, ShieldCheckIcon, SumsIcon } from "@/components/Icons";
import type { components } from "@/lib/api/schema";
import { formatMoney } from "@/lib/quote/money";
import type { QuoteCheckRequest } from "@/lib/quote/quoteForm";

export interface CheckedQuote {
  request: QuoteCheckRequest;
  report: components["schemas"]["QuoteCheckReport"];
}

const ROUNDING = "Garages can round the VAT in different ways";

/** The generated types allow text for a number, because .NET can read one from text. */
export function describeQuote({ request, report }: CheckedQuote): {
  heading: string;
  advice?: string;
  question?: string;
  /** What the short card must say too, so that the heading does not mislead. */
  note?: string;
  /** The difference is so small that it may only be rounding. */
  mayBeRounding?: boolean;
} {
  const total = Number(report.totalGbp);
  const vat = Number(report.vatAmountGbp);
  const gaps = [report.vatDifferenceGbp, report.totalDifferenceGbp].map(Number);

  if (report.result === "NoTotalGiven") {
    return { heading: `The total should be ${formatMoney(total)}` };
  }
  if (report.result === "Matches") {
    const note = gaps.some(Boolean)
      ? `${ROUNDING}, so a difference this small is normal.`
      : undefined;
    return { heading: "The total is correct", advice: note, note };
  }

  // The lines alone make the total, so the likely cause is the choice at the top of the form.
  if (
    request.vatMode === "Added" &&
    vat > 0 &&
    Number(request.statedTotalGbp) === Number(report.subtotalExVatGbp)
  ) {
    return {
      heading: "Check how the quote shows VAT",
      advice:
        "Your lines add up to the total before any VAT is added. If the prices include VAT, or there is no VAT, change that choice at the top and check again.",
      note: "Your lines add up to the total before any VAT is added. If the prices include VAT, or there is no VAT, change that choice.",
    };
  }

  const isVat = report.result === "WrongVat";
  const [vatGap = 0, totalGap = 0] = gaps;
  const gap = isVat ? vatGap : totalGap;
  const name = isVat ? "VAT" : "total";
  const stated = Number(isVat ? request.statedVatGbp : request.statedTotalGbp);
  const compare = (amount: number) =>
    `${formatMoney(Math.abs(amount))} ${amount > 0 ? "more" : "less"}`;
  const mayBeRounding = Math.abs(gap) < 1 && vat > 0 && (isVat || request.statedVatGbp === null);
  return {
    mayBeRounding,
    note: mayBeRounding ? `${ROUNDING}, so this may only be rounding.` : undefined,
    heading: `The ${name} is ${compare(gap)} than it should be`,
    advice: [
      isVat && totalGap ? `The total is ${compare(totalGap)} than it should be too.` : "",
      mayBeRounding ? `${ROUNDING}, so this may only be rounding.` : "",
      "First check that every line is typed in, and that the VAT choices match the quote. Then you can ask:",
    ]
      .filter(Boolean)
      .join(" "),
    question: `I make the ${name} ${formatMoney(isVat ? vat : total)}, but the quote says ${formatMoney(stated)}. Can you explain the difference?`,
  };
}

/** Green and a tick need a total that we compared. Without one, there is only our own sum. */
const RIGHT = {
  Icon: ShieldCheckIcon,
  tone: "clear",
  border: "border-status-success",
  ink: "text-status-success",
} as const;
const WRONG = {
  Icon: ShieldAlertIcon,
  tone: "attention",
  border: "border-status-warning",
  ink: "text-status-warning",
} as const;
export const QUOTE_LOOK = {
  Matches: RIGHT,
  WrongVat: WRONG,
  WrongTotal: WRONG,
  NoTotalGiven: {
    Icon: SumsIcon,
    tone: "neutral",
    border: "border-border-secondary",
    ink: "text-text-secondary",
  },
} as const satisfies Record<CheckedQuote["report"]["result"], object>;

export function QuoteResult({
  quote,
  headingRef,
}: {
  quote: CheckedQuote;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const id = useId();
  const { request, report } = quote;
  const { heading, advice, question } = describeQuote(quote);
  const { Icon, border, ink } = QUOTE_LOOK[report.result];

  const rows = [
    { name: "Before VAT", ours: report.subtotalExVatGbp },
    { name: "VAT at 20%", ours: report.vatAmountGbp, theirs: request.statedVatGbp },
    { name: "Total", ours: report.totalGbp, theirs: request.statedTotalGbp },
  ].filter(({ name }) => name === "Total" || request.vatMode !== "None");

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`bg-bg-secondary flex scroll-mt-16 flex-col gap-5 rounded-lg border-2 p-5 sm:p-6 ${border}`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`mt-1 h-6 w-6 shrink-0 ${ink}`} />
        <h2
          ref={headingRef}
          id={`${id}-title`}
          data-part="result"
          tabIndex={-1}
          className="text-text-primary min-w-0 scroll-mt-5 text-2xl leading-tight font-bold text-balance break-words outline-none"
        >
          {heading}
        </h2>
      </div>

      {/* With very large text, the figures are wider than a phone, so they scroll in their own box. */}
      <div
        role="group"
        aria-label="Our calculation"
        tabIndex={0}
        className="relative overflow-x-auto"
      >
        <table className="text-text-primary w-full text-base tabular-nums">
          <caption className="sr-only">Our calculation, next to the quote</caption>
          <thead>
            <tr className="text-text-secondary text-sm">
              <td />
              <th scope="col" className="pb-2 text-right font-medium">
                Our calculation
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
      </div>

      {advice || question ? (
        <div className="border-border-primary flex flex-col gap-2 border-t pt-4">
          {question ? (
            <h3 className="text-text-primary text-base font-bold">What to ask the garage</h3>
          ) : null}
          <p className="text-text-secondary text-base leading-relaxed">{advice}</p>
          {question ? (
            <p className="text-text-primary text-base leading-relaxed">{question}</p>
          ) : null}
        </div>
      ) : null}
      <p className="text-text-secondary text-sm leading-relaxed">
        This checks the arithmetic only. It does not say if the work is needed or if the price is
        fair.
      </p>
    </section>
  );
}
