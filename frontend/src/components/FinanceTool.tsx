import type { ReactNode } from "react";

import { CHIP_CLASS, SUBMIT_CLASS } from "@/components/chat/cardClasses";
import { FinanceAnswer } from "@/components/FinanceAnswer";
import { FINANCE_LAW, LawLink } from "@/components/FinanceLaw";
import { InfoButton } from "@/components/InfoButton";
import { SumsIcon } from "@/components/Icons";
import { type Field, FIELDS, GROUPS } from "@/lib/finance/financeForm";
import type { FinanceCheck } from "@/lib/finance/useFinanceCheck";

/** The finance words, explained where a person meets them (#158). The owner approved these words and this place. */
const INFO: Partial<Record<Field, ReactNode>> = {
  contribution: (
    <InfoButton about="About: Dealer contribution" className="-my-2.5 -mr-3 -ml-2">
      Money from the dealer or lender towards your deposit. If the agreement shows it as part of the
      deposit, enter it here. It then counts in the total price.{" "}
      <LawLink href={FINANCE_LAW.section189} isTall>
        Consumer Credit Act 1974, section 189
      </LawLink>
    </InfoButton>
  ),
  balloon: (
    <InfoButton about="About: Final balloon payment" className="-my-2.5 -mr-3 -ml-2">
      One larger payment at the end. On a PCP you choose: pay it and keep the car, or hand the car
      back. On hire purchase with a balloon payment, it is not optional.{" "}
      <LawLink href={FINANCE_LAW.hmrcPcp} isTall>
        HMRC brief on PCP, 2019
      </LawLink>
    </InfoButton>
  ),
  fee: (
    <InfoButton about="About: Fee at the end" className="-my-2.5 -mr-3 -ml-2">
      A fee due at the end, such as an option to purchase fee. It counts in the total price. If you
      paid a fee at the start, add it to the deposit. Do not include charges for late or missed
      payments.{" "}
      <LawLink href={FINANCE_LAW.section189} isTall>
        Consumer Credit Act 1974, section 189
      </LawLink>
    </InfoButton>
  ),
  printedTotal: (
    <InfoButton about="About: Total amount payable" className="-my-2.5 -mr-3 -ml-2">
      The agreement must state this total. It includes the deposit and the cost of the credit.{" "}
      <LawLink href={FINANCE_LAW.agreements} isTall>
        Consumer Credit (Agreements) Regulations 2010, schedule 1
      </LawLink>
    </InfoButton>
  ),
  apr: (
    <InfoButton about="About: APR" className="-my-2.5 -mr-3 -ml-2">
      The annual percentage rate of charge: what the credit costs for a year, as a percentage. Use
      it to compare offers.{" "}
      <LawLink href={FINANCE_LAW.apr} isTall>
        Consumer Credit (Agreements) Regulations 2010, regulation 1
      </LawLink>
    </InfoButton>
  ),
};

const UNIT_CLASS =
  "text-text-secondary pointer-events-none absolute inset-y-0 flex items-center text-base";
const Optional = () => <span className="text-text-secondary font-normal"> (optional)</span>;

function FigureField({ field, check }: { field: Field; check: FinanceCheck }) {
  const { label, kind, isOptional, hint } = FIELDS[field];
  const id = check.idOf(field);
  const problem = check.problems.get(field);
  const described = [problem && `${id}-problem`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
    // An explanation opens above or under the whole field, so it never covers what it explains.
    <div data-explained className="flex min-w-0 flex-col gap-1.5">
      <div className="flex min-h-6 flex-wrap items-center gap-x-0.5">
        <label
          htmlFor={id}
          className={`text-text-primary text-[0.95rem] font-semibold ${INFO[field] ? "max-w-[calc(100%-2.375rem)]" : ""}`}
        >
          {label}
          {isOptional ? <Optional /> : null}
        </label>
        {INFO[field]}
      </div>
      <div className="relative">
        {kind === "amount" ? (
          <span aria-hidden="true" className={`${UNIT_CLASS} left-3.5`}>
            £
          </span>
        ) : null}
        <input
          id={id}
          type="text"
          inputMode={kind === "count" ? "numeric" : "decimal"}
          autoComplete="off"
          value={check.form[field]}
          aria-invalid={problem ? true : undefined}
          aria-describedby={described || undefined}
          onChange={(event) => check.change(field, event.target.value)}
          className={`text-text-primary min-h-12 w-full rounded-md border px-3.5 text-base tabular-nums ${kind === "amount" ? "pl-7.5" : ""} ${kind === "percent" ? "pr-9" : ""} ${problem ? "border-status-danger bg-status-danger/10 ring-status-danger ring-1" : "border-border-secondary bg-bg-secondary"}`}
        />
        {kind === "percent" ? (
          <span aria-hidden="true" className={`${UNIT_CLASS} right-3.5`}>
            %
          </span>
        ) : null}
      </div>
      {problem ? (
        <p id={`${id}-problem`} className="text-status-danger text-sm font-semibold">
          {problem}
        </p>
      ) : null}
      {hint ? (
        <p id={`${id}-hint`} className="text-text-secondary text-sm text-pretty">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The finance check in its large window: the form, and the answer beside it. On a phone the answer stands below. The
 * layout and every word are from docs/design-review/2026-review/finance/direction-a.html.
 */
export function FinanceTool({ check }: { check: FinanceCheck }) {
  const { view } = check;
  const isWaiting = view.kind === "waiting";
  return (
    <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start xl:grid-cols-[minmax(0,4fr)_minmax(0,3fr)]">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void check.check();
        }}
        // Only on a screen that shows all of it, or its button would stay out of sight.
        className="flex min-w-0 flex-col gap-7.5 [@media(min-width:64rem)_and_(min-height:70rem)]:sticky [@media(min-width:64rem)_and_(min-height:70rem)]:top-5"
      >
        {GROUPS.map(({ title, isOptional, fields }) => (
          <fieldset key={title} className="min-w-0">
            <legend className="text-text-primary mb-3.5 text-lg font-bold">
              {title}
              {isOptional ? <Optional /> : null}
            </legend>
            <div className="grid grid-cols-1 gap-x-4 gap-y-4.5 sm:grid-cols-2">
              {fields.map((field) => (
                <FigureField key={field} field={field} check={check} />
              ))}
            </div>
          </fieldset>
        ))}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
          <button type="submit" aria-disabled={isWaiting || undefined} className={SUBMIT_CLASS}>
            <SumsIcon className="h-5 w-5 shrink-0" />
            Check these figures
          </button>
          <button
            type="button"
            onClick={check.clear}
            className={`${CHIP_CLASS} min-h-13 justify-center px-6 text-base`}
          >
            Clear
          </button>
        </div>
      </form>
      <FinanceAnswer check={check} />
    </div>
  );
}
