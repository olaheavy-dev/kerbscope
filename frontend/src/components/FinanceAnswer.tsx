import type { ComponentType, ReactNode } from "react";

import { MAIN_CHIP_CLASS, PANEL_CLASS } from "@/components/chat/cardClasses";
import { Waiting } from "@/components/chat/Waiting";
import { ErrorBox, LimitLine } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { FINANCE_LAW, LawLink } from "@/components/FinanceLaw";
import {
  CalendarCheckIcon,
  CheckIcon,
  GaugeIcon,
  PencilIcon,
  RetryIcon,
  WarningIcon,
  WrenchIcon,
} from "@/components/Icons";
import {
  besideCashPrice,
  CHANGED,
  CHECKING,
  DIFFERENT,
  FAILED,
  halfwayRule,
  isAbove,
  LOSE_THE_RIGHT,
  NOT_ADVICE,
  plural,
  SMALLER_AMOUNT,
  STILL_THERE,
  totalsDiffer,
  whoPays,
  wrongTitle,
} from "@/lib/finance/answerWords";
import {
  ALL_FIELDS,
  FIELDS,
  type FinanceReport,
  NEEDED,
  type NeededField,
  type Problems,
  readField,
} from "@/lib/finance/financeForm";
import { formatGbp } from "@/lib/finance/typed";
import { type Limit, limitOf } from "@/lib/vehicles/limits";
import type { CheckedFinance, FinanceCheck } from "@/lib/finance/useFinanceCheck";

type Icon = ComponentType<{ className?: string }>;

const NOTE_CLASS = "text-text-secondary text-sm leading-relaxed";
const AMOUNT_CLASS = "font-mono whitespace-nowrap";
const SHAPE_CLASS = "bg-border-primary animate-pulse rounded-sm motion-reduce:animate-none";

const TOTAL_TITLE = "Total amount payable";
const EMPTY_TITLE = "Your answer shows here";

/** The limit, and that nothing that was typed is gone. */
export const withFigures = (limit: Limit): Limit => ({
  ...limit,
  line: [limit.line, STILL_THERE].filter(Boolean).join(" "),
});

export const FinanceNote = () => <p className={NOTE_CLASS}>{NOT_ADVICE}</p>;

const Block = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="bg-bg-secondary border-border-primary flex min-w-0 flex-col gap-4 rounded-lg border px-[min(1rem,4vw)] py-4.5 sm:px-6 sm:py-5.5">
    {title ? <h3 className="text-text-primary text-lg leading-tight font-bold">{title}</h3> : null}
    {children}
  </section>
);

const NOTICES = {
  ok: { panel: PANEL_CLASS.clear, icon: "text-status-success", Icon: CheckIcon },
  warn: { panel: PANEL_CLASS.attention, icon: "text-status-warning", Icon: WarningIcon },
  danger: { panel: PANEL_CLASS.warning, icon: "text-status-danger", Icon: WarningIcon },
  plain: { panel: PANEL_CLASS.neutral, icon: "text-accent-primary", Icon: PencilIcon },
};

/** A tinted line about one figure. Green is only for "checked and good". */
export function Notice({
  tone,
  Icon,
  title,
  children,
}: {
  tone: keyof typeof NOTICES;
  Icon?: Icon;
  title: string;
  children?: ReactNode;
}) {
  const look = NOTICES[tone];
  const Shown = Icon ?? look.Icon;
  return (
    // With very large letters on a phone, the words go under the icon.
    <div
      className={`flex flex-wrap items-start gap-3 rounded-md p-[min(0.875rem,4vw)] text-[0.95rem] ${look.panel}`}
    >
      <Shown className={`mt-0.5 h-5 w-5 shrink-0 ${look.icon}`} />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

export const ChangedNotice = () => (
  <Notice tone="plain" title={CHANGED.title}>
    <p>{CHANGED.text}</p>
  </Notice>
);

function Points({ points }: { points: readonly { key: string; Icon: Icon; text: ReactNode }[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {points.map(({ key, Icon, text }) => (
        <li key={key} className="flex items-start gap-3">
          <Icon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
          <span className="min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** The car of our logo. */
const RoadCar = ({ at, isFaint = false }: { at: number; isFaint?: boolean }) => (
  <svg
    viewBox="5 16 29 14"
    aria-hidden="true"
    className={`fill-text-primary absolute bottom-[calc(0.875rem+1px)] -ml-6 h-6 w-12 ${isFaint ? "opacity-35" : ""}`}
    style={{ left: `clamp(1.5rem, ${at}%, calc(100% - 1.5rem))` }}
  >
    <path
      fillRule="evenodd"
      d="M6.8 23.2L10.6 18.2C11.4 17.1 12.7 16.5 14.1 16.5H22.2C23.5 16.5 24.7 17.1 25.6 18.1L28.4 21.2H31.2C32.4 21.2 33.4 22.2 33.4 23.4V25.8C33.4 26.5 32.8 27 32.1 27H30.5C30.1 25 28.4 23.5 26.3 23.5C24.2 23.5 22.5 25 22.1 27H16.2C15.8 25 14.1 23.5 12 23.5C9.9 23.5 8.2 25 7.8 27H6.5C5.8 27 5.3 26.5 5.3 25.8V24.2C5.3 23.7 5.6 23.3 6.1 23.2H6.8ZM13.9 18.9L11.7 21.6H23.2L21.1 18.9H13.9Z"
    />
    <circle cx="12" cy="27.2" r="2.2" />
    <circle cx="26.3" cy="27.2" r="2.2" />
  </svg>
);

const RoadPost = ({ isFaint = false }: { isFaint?: boolean }) => (
  <div
    className={`bg-text-primary ring-bg-secondary absolute -top-2.5 left-1/2 -ml-0.5 h-8.5 w-1 rounded-xs ring-2 ${isFaint ? "opacity-35" : ""}`}
  />
);

const TRACK_CLASS = "bg-border-primary relative h-3.5 rounded-full";

/** The road to the halfway point: the car stands where the payments are now. */
function Road({ report }: { report: FinanceReport }) {
  const { earlyEnd, halfway, totalPayableGbp } = report;
  const paid = Number(earlyEnd.paidSoFarGbp);
  const total = Number(totalPayableGbp);
  // Only a place in the picture. No figure on the page comes from it.
  const at = total > 0 ? Math.min(100, (paid / total) * 100) : 0;
  const words = `${isAbove(earlyEnd.paymentsMade) ? "Paid so far" : "After the deposit"}: ${formatGbp(paid)}`;
  return (
    <div
      role="img"
      aria-label={`${words}. Halfway point: ${formatGbp(halfway.amountGbp)}. Total: ${formatGbp(total)}.`}
      className="@container text-sm"
    >
      <p className={`mb-7 font-semibold ${at > 50 ? "text-right" : ""}`}>{words}</p>
      <div className={TRACK_CLASS}>
        <div className="bg-cta-bg h-full min-w-3.5 rounded-full" style={{ width: `${at}%` }} />
        <RoadPost />
        <RoadCar at={at} />
      </div>
      <div className="relative mt-3.5 leading-snug">
        <p className="text-center">
          <span className="block font-semibold">Halfway</span>
          {formatGbp(halfway.amountGbp)}
        </p>
        <p className="text-text-secondary text-right @min-[15rem]:absolute @min-[15rem]:top-0 @min-[15rem]:right-0">
          {formatGbp(total)}
        </p>
      </div>
    </div>
  );
}

/** What the person may owe when they end the agreement now. The card and the window both say it. */
export function EndingNow({
  report,
  isShort = false,
}: {
  report: FinanceReport;
  isShort?: boolean;
}) {
  const { paymentsStillToFallDue, paymentsMade, paymentsMissed, missedPaymentsGbp } =
    report.earlyEnd;
  const { toReachHalfGbp, mayOweGbp } = report.earlyEnd;
  const hasMissed = isAbove(paymentsMissed);
  const stillDue = `${plural(paymentsMissed, "missed payment")}, still due`;
  if (!paymentsStillToFallDue || toReachHalfGbp === null || mayOweGbp === null) {
    return hasMissed ? (
      <Notice tone="warn" title={`${stillDue}: ${formatGbp(missedPaymentsGbp)}`} />
    ) : null;
  }
  const title = `If you end it now, you may owe ${formatGbp(mayOweGbp)}`;
  if (hasMissed && isShort) {
    return (
      <Notice tone="warn" title={title}>
        <p>
          {formatGbp(missedPaymentsGbp)} of it is missed payments. You lose the right to end it if
          the finance company ends the agreement first.
        </p>
      </Notice>
    );
  }
  if (isShort) return null;
  if (hasMissed) {
    const rows = [
      { name: stillDue, amount: missedPaymentsGbp },
      ...(isAbove(toReachHalfGbp)
        ? [{ name: "To reach the halfway point", amount: toReachHalfGbp }]
        : []),
    ];
    const rowClass = "flex flex-wrap justify-between gap-x-4";
    return (
      <Notice tone="warn" title={title}>
        <dl className="mt-2.5 flex flex-col gap-2">
          {rows.map(({ name, amount }) => (
            <div key={name} className={rowClass}>
              <dt>{name}</dt>
              <dd className={`${AMOUNT_CLASS} ml-auto font-medium`}>{formatGbp(amount)}</dd>
            </div>
          ))}
          <div className={`${rowClass} border-text-primary border-t-2 pt-2 font-bold`}>
            <dt>Together</dt>
            <dd className={`${AMOUNT_CLASS} ml-auto`}>{formatGbp(mayOweGbp)}</dd>
          </div>
        </dl>
        <p className="mt-3">{LOSE_THE_RIGHT}</p>
      </Notice>
    );
  }
  if (!isAbove(paymentsMade)) return null;
  return isAbove(toReachHalfGbp) ? (
    <Notice tone="plain" Icon={GaugeIcon} title={title}>
      <p>That is what is left to the halfway point.</p>
    </Notice>
  ) : (
    <Notice tone="ok" title="You have reached the halfway point">
      <p>If you end it now, there is nothing more to pay up to half.</p>
    </Notice>
  );
}

function Ledger({ report }: { report: FinanceReport }) {
  const rows = [
    { name: "Deposit", amount: report.depositGbp, isShown: true },
    {
      name: "Dealer contribution",
      trace: "Part of the deposit",
      amount: report.dealerContributionGbp,
      isShown: isAbove(report.dealerContributionGbp),
    },
    {
      name: "Monthly payments",
      trace: `${report.numberOfPayments} × ${formatGbp(report.monthlyPaymentGbp)}`,
      amount: report.totalMonthlyPaymentsGbp,
      isShown: true,
    },
    {
      name: "Final balloon payment",
      amount: report.balloonPaymentGbp,
      isShown: isAbove(report.balloonPaymentGbp),
    },
    { name: "Fee at the end", amount: report.feeAtEndGbp, isShown: isAbove(report.feeAtEndGbp) },
  ].filter(({ isShown }) => isShown);
  const amountClass = `${AMOUNT_CLASS} pl-4 text-right align-top`;
  return (
    <table className="w-full border-collapse text-left">
      <caption className="sr-only">How the total is made</caption>
      <tbody>
        {rows.map(({ name, trace, amount }) => (
          <tr key={name} className="border-border-primary not-last:border-b">
            <th scope="row" className="py-2.5 align-top font-semibold wrap-anywhere">
              {name}
              {trace ? (
                <span className="text-text-secondary block text-sm font-normal">{trace}</span>
              ) : null}
            </th>
            <td className={`${amountClass} py-2.5 font-medium`}>{formatGbp(amount)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-text-primary border-t-2">
          <th scope="row" className="pt-2.5 font-bold">
            Total
          </th>
          <td className={`${amountClass} pt-2.5 font-bold`}>{formatGbp(report.totalPayableGbp)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

function AmountRow({ name, note, amount }: { name: string; note?: string; amount: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 font-semibold sm:flex-nowrap">
      <p className="min-w-0 flex-1 basis-40">
        {name}
        {note ? <span className={`block font-normal ${NOTE_CLASS}`}>{note}</span> : null}
      </p>
      <p className={`${AMOUNT_CLASS} ml-auto font-medium`}>{amount}</p>
    </div>
  );
}

function FullAnswer({ checked: { report, typed } }: { checked: CheckedFinance }) {
  const { earlyEnd, printedTotal } = report;
  const hasMissed = isAbove(earlyEnd.paymentsMissed);
  const hasFee = isAbove(report.feeAtEndGbp);
  // These two are not in any sum. The page repeats what the person typed.
  const apr = readField(typed, "apr");
  const extras = readField(typed, "extras");
  const summary = [
    whoPays(report),
    besideCashPrice(report) || "Add the car's cash price to see how much the total is above it.",
    apr === null ? "" : `The offer says ${apr}% APR.`,
  ];
  return (
    <>
      <Block>
        <div>
          <p className="text-text-secondary font-semibold">{TOTAL_TITLE}</p>
          <p className="text-[min(clamp(2.3rem,7vw,2.9rem),15vw)] leading-[1.1] font-bold tracking-[-0.03em] break-words">
            {formatGbp(report.totalPayableGbp)}
          </p>
          <p className="mt-1.5">{summary.filter(Boolean).join(" ")}</p>
        </div>
        <Ledger report={report} />
        {!printedTotal ? null : Number(printedTotal.differenceGbp) === 0 ? (
          <Notice tone="ok" title="Same as the total on your agreement">
            <p>Both are {formatGbp(report.totalPayableGbp)}.</p>
          </Notice>
        ) : (
          <Notice tone="warn" title={DIFFERENT}>
            <p>{totalsDiffer(report)}</p>
          </Notice>
        )}
        {extras !== null && isAbove(extras) ? (
          <AmountRow
            name="Extras you can refuse"
            note="Not in the total"
            amount={formatGbp(extras)}
          />
        ) : null}
      </Block>

      <Block title="If you end the agreement early">
        <p>
          You may end it at any time before the final payment falls due, by giving notice to the
          finance company. What you may owe depends on the halfway point, which is half of the total
          price.{earlyEnd.paymentsStillToFallDue ? ` ${SMALLER_AMOUNT}` : ""}
        </p>
        <Road report={report} />
        <EndingNow report={report} />
        <Points
          points={[
            ...(isAbove(earlyEnd.paymentsMade) || hasMissed
              ? []
              : [{ key: "half", Icon: GaugeIcon, text: halfwayRule(report) }]),
            ...(hasMissed
              ? []
              : [
                  {
                    key: "missed",
                    Icon: CalendarCheckIcon,
                    text: "Any missed payments are still due.",
                  },
                ]),
            // With missed payments, it stands next to the figure.
            ...(hasMissed && earlyEnd.paymentsStillToFallDue
              ? []
              : [{ key: "lose", Icon: WarningIcon, text: LOSE_THE_RIGHT }]),
            {
              key: "damage",
              Icon: WrenchIcon,
              text: "You may also owe for damage, if you did not take reasonable care of the car.",
            },
          ]}
        />
        <div className={`${NOTE_CLASS} flex flex-col gap-2`}>
          <p>
            This is for regulated hire purchase and conditional sale agreements. A PCP is{" "}
            <LawLink href={FINANCE_LAW.fca}>a type of hire purchase</LawLink>. It is not for a lease
            or a personal loan. The heading of a regulated agreement says{" "}
            <LawLink href={FINANCE_LAW.agreements}>
              &quot;regulated by the Consumer Credit Act 1974&quot;
            </LawLink>
            .
          </p>
          <p>
            Consumer Credit Act 1974: <LawLink href={FINANCE_LAW.section99}>section 99</LawLink>{" "}
            (the right to end), <LawLink href={FINANCE_LAW.section100}>section 100</LawLink> (what
            you may owe) and <LawLink href={FINANCE_LAW.section189}>section 189</LawLink> (the total
            price). When you lose the right:{" "}
            <LawLink href={FINANCE_LAW.section87}>section 87</LawLink>,{" "}
            <LawLink href={FINANCE_LAW.defaultNotice}>the default notice form, paragraph 9</LawLink>
            , and{" "}
            <LawLink href={FINANCE_LAW.shelter}>Shelter&apos;s guide for debt advisers</LawLink>.
          </p>
        </div>
      </Block>

      {report.totalIfPcpHandedBackGbp === null ? null : (
        <Block title="If you hand the car back at the end of a PCP">
          <AmountRow
            name={`Total without the balloon payment${hasFee ? " and the fee at the end" : ""}`}
            amount={formatGbp(report.totalIfPcpHandedBackGbp)}
          />
          <p>
            This choice comes from your agreement. It is separate from the legal right to end early.
          </p>
          <p>
            {isAbove(report.dealerContributionGbp)
              ? `${formatGbp(report.dealerContributionGbp)} of this total is from the dealer. `
              : ""}
            Check the agreement for charges for extra miles and for damage
            {hasFee ? ", and for whether the fee is still due" : ""}. This figure does not include
            them.
          </p>
        </Block>
      )}
      <FinanceNote />
    </>
  );
}

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const NUMBERS = ["", "One", "Two", "Three", "Four"];

const missingTitle = (count: number) => `${NUMBERS[count]} figure${count === 1 ? "" : "s"} to add`;

const Missing = ({ missing }: { missing: readonly NeededField[] }) => (
  <Block title={missingTitle(missing.length)}>
    <Points
      points={missing.map((field) => ({
        key: field,
        Icon: PencilIcon,
        text: capital(NEEDED[field]),
      }))}
    />
    <p>Then press &quot;Check these figures&quot;.</p>
    <FinanceNote />
  </Block>
);

const Wrong = ({ problems }: { problems: Problems }) => (
  <Block title={wrongTitle(problems.size)}>
    <Points
      points={ALL_FIELDS.filter((field) => problems.has(field)).map((field) => ({
        key: field,
        Icon: PencilIcon,
        text: (
          <>
            <strong className="font-semibold">{FIELDS[field].label}:</strong> {problems.get(field)}
          </>
        ),
      }))}
    />
    <FinanceNote />
  </Block>
);

const Empty = () => (
  <Block title={EMPTY_TITLE}>
    <p>
      We need four figures: the deposit, the monthly payment, the number of payments and the final
      balloon payment.
    </p>
    <div aria-hidden="true" className="pt-11 text-sm">
      <div className={TRACK_CLASS}>
        <RoadPost isFaint />
        <RoadCar at={0} isFaint />
      </div>
      <p className="mt-3.5 text-center font-semibold">Halfway</p>
    </div>
    <FinanceNote />
  </Block>
);

type FailedView = Extract<FinanceCheck["view"], { kind: "failed" }>;

const failedLine = ({ reason }: FailedView) =>
  `${STILL_THERE} ${reason ?? "Try again in a moment."}`;

/** The limit that stopped the check, when that is why it failed. */
function limitIn({ reason }: FailedView): Limit | null {
  const limit = reason ? limitOf(reason) : null;
  return limit && withFigures(limit);
}

/** The heading that a person sees, as the name of the answer area for a person who hears the page. */
function headingOf(view: FinanceCheck["view"]): string {
  switch (view.kind) {
    case "answer":
      return `${TOTAL_TITLE} ${formatGbp(view.checked.report.totalPayableGbp)}`;
    case "waiting":
      return CHECKING.title;
    case "failed": {
      // All of the message, because the focus goes here and nothing else reads it out.
      const limit = limitIn(view);
      return limit ? `${limit.title} ${limit.line}` : `${FAILED}. ${failedLine(view)}`;
    }
    case "wrong":
      return wrongTitle(view.problems.size);
    case "missing":
      return missingTitle(view.missing.length);
    case "empty":
      return EMPTY_TITLE;
  }
}

/** The answer in the large window, or what stands in its place until there is one. */
export function FinanceAnswer({ check }: { check: FinanceCheck }) {
  const { view } = check;
  const limit = view.kind === "failed" ? limitIn(view) : null;
  // The answer itself takes the focus. These change while the focus is somewhere else.
  const said =
    view.kind === "waiting"
      ? CHECKING.title
      : view.kind === "answer" && view.isChanged
        ? `${CHANGED.title}. ${CHANGED.text}`
        : view.kind === "failed" && view.isAside
          ? headingOf(view)
          : "";
  return (
    <div
      id={check.idOf("answer")}
      data-part="result"
      role="group"
      aria-label={headingOf(view)}
      tabIndex={-1}
      className="text-text-primary flex min-w-0 scroll-mt-3 flex-col gap-4 text-base leading-normal outline-none lg:sticky lg:top-5"
    >
      <p role="status" className="sr-only">
        {said}
      </p>
      {view.kind === "answer" ? (
        <>
          {view.isChanged ? <ChangedNotice /> : null}
          <FullAnswer checked={view.checked} />
        </>
      ) : view.kind === "waiting" ? (
        <Block>
          <Waiting {...CHECKING} />
          <div className={`h-11 w-[45%] ${SHAPE_CLASS}`} />
          <div className={`h-4.5 ${SHAPE_CLASS}`} />
          <div className={`h-4.5 ${SHAPE_CLASS}`} />
          <div className={`h-4.5 w-[70%] ${SHAPE_CLASS}`} />
        </Block>
      ) : view.kind === "failed" && !view.reason ? (
        <>
          <ErrorBox
            failed={{ title: FAILED, line: failedLine(view) }}
            reference={view.reference}
            // The focus or the status above says it already.
            isAlert={false}
            onRetry={() => void check.check()}
          />
          <FinanceNote />
        </>
      ) : view.kind === "failed" ? (
        // The API's own reason, such as a limit: nothing is broken.
        <Block>
          {limit ? (
            <LimitLine limit={limit} isAlert={false} />
          ) : (
            <Notice tone="danger" title={FAILED}>
              <p>{failedLine(view)}</p>
            </Notice>
          )}
          {view.reference ? <ErrorReference value={view.reference} /> : null}
          <div>
            <button type="button" onClick={() => void check.check()} className={MAIN_CHIP_CLASS}>
              <RetryIcon className="h-5 w-5 shrink-0" />
              Try again
            </button>
          </div>
          <FinanceNote />
        </Block>
      ) : view.kind === "wrong" ? (
        <Wrong problems={view.problems} />
      ) : view.kind === "missing" ? (
        <Missing missing={view.missing} />
      ) : (
        <Empty />
      )}
    </div>
  );
}
