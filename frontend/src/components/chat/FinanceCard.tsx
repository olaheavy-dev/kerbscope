import type { ComponentType } from "react";

import { FinanceStartPanel, ResultRoad } from "@/components/chat/FinanceRoad";
import { BUTTONS_CLASS, OpenButton, ToolCard } from "@/components/chat/ToolCards";
import { Waiting } from "@/components/chat/Waiting";
import { LimitLine } from "@/components/ErrorBox";
import {
  ChangedNotice,
  EndingNow,
  FinanceNote,
  Notice,
  limitWithFigures,
} from "@/components/FinanceAnswer";
import { FinanceTool } from "@/components/FinanceTool";
import {
  CalendarCheckIcon,
  CarIcon,
  ExpandIcon,
  GaugeIcon,
  PencilIcon,
  PoundIcon,
  RecordIcon,
  RetryIcon,
  SumsIcon,
  WarningIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import {
  besideCashPrice,
  CHECKING,
  DIFFERENT,
  FAILED,
  isAbove,
  paidSoFar,
  plural,
  STILL_THERE,
  whenHalfway,
  whoPays,
  wrongTitle,
} from "@/lib/finance/answerWords";
import { type Field, type FinanceReport, NEEDED } from "@/lib/finance/financeForm";
import { formatGbp } from "@/lib/finance/typed";
import { type FinanceView, useFinanceCheck } from "@/lib/finance/useFinanceCheck";
import type { OpenWindow } from "@/components/DetailsDialog";

type Icon = ComponentType<{ className?: string }>;

function Head({
  title,
  text,
  isWrong = false,
}: {
  title: string;
  text?: string;
  isWrong?: boolean;
}) {
  return (
    // With very large letters on a phone, the words go under the icon.
    <div className="flex flex-wrap items-center gap-3.5">
      {isWrong ? (
        <span className="bg-status-danger/10 text-status-danger grid h-11 w-11 shrink-0 place-items-center rounded-md">
          <WarningIcon className="h-6 w-6" />
        </span>
      ) : (
        <IconTile Icon={SumsIcon} />
      )}
      <div className="min-w-0 flex-1 basis-40">
        <h2 className="text-text-primary text-xl leading-tight font-bold">{title}</h2>
        {text ? <p className="text-text-secondary text-base">{text}</p> : null}
      </div>
    </div>
  );
}

const POINTS: readonly { Icon: Icon; text: string }[] = [
  {
    Icon: PoundIcon,
    text: "The total amount payable, and how much it is above the car's price",
  },
  { Icon: RecordIcon, text: "Our sum beside the total on your agreement" },
  { Icon: GaugeIcon, text: "The halfway point, and what you may owe if you end early" },
];

function Facts({ report }: { report: FinanceReport }) {
  const hasFee = isAbove(report.feeAtEndGbp);
  const contribution = report.dealerContributionGbp;
  const facts = [
    {
      Icon: PoundIcon,
      name: "Deposit",
      amount: report.depositWithContributionGbp,
      notes: isAbove(contribution) ? [`With ${formatGbp(contribution)} from the dealer`] : [],
    },
    {
      Icon: CalendarCheckIcon,
      name: "Monthly payments",
      amount: report.totalMonthlyPaymentsGbp,
      notes: [
        `${plural(report.numberOfPayments, "payment")} of ${formatGbp(report.monthlyPaymentGbp)}`,
      ],
    },
    ...(isAbove(report.balloonPaymentGbp)
      ? [
          {
            Icon: CarIcon,
            name: "Final balloon payment",
            amount: report.balloonPaymentGbp,
            notes: hasFee ? [`And a fee of ${formatGbp(report.feeAtEndGbp)} at the end`] : [],
          },
        ]
      : hasFee
        ? [
            {
              Icon: PoundIcon,
              name: "Fee at the end",
              amount: report.feeAtEndGbp,
              notes: ["In the total"],
            },
          ]
        : []),
    {
      Icon: GaugeIcon,
      name: "Halfway point",
      amount: report.halfway.amountGbp,
      notes: [
        ...(isAbove(report.earlyEnd.paymentsMade) ? [paidSoFar(report)] : []),
        whenHalfway(report),
        "Matters if you end the agreement early",
      ],
    },
  ];
  return (
    <dl className="grid gap-x-7 gap-y-4 sm:grid-cols-2">
      {facts.map(({ Icon, name, amount, notes }) => (
        <div
          key={name}
          className="text-text-primary flex flex-wrap content-start items-start gap-x-3 text-base"
        >
          <dt className="flex min-w-0 items-start gap-3 font-semibold">
            <Icon className="text-accent-primary h-6 w-6 shrink-0" />
            {name}
          </dt>
          <dd className="ml-auto font-bold">{formatGbp(amount)}</dd>
          {notes.map((note) => (
            <dd key={note} className="text-text-secondary basis-full pl-9 text-sm">
              {note}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}

/** The same words as the card. The API's own reason shows in the window, unless it is a limit. */
function spokenFailure(view: Extract<FinanceView, { kind: "failed" }>): string {
  const limit = limitWithFigures(view);
  return limit ? `${limit.title} ${limit.line}` : FAILED;
}

/** What a screen reader hears when a result comes after the window closed. */
function spoken(view: FinanceView): string {
  switch (view.kind) {
    case "waiting":
      return CHECKING.title;
    case "failed":
      return spokenFailure(view);
    case "wrong":
      return wrongTitle(view.problems.size);
    case "answer":
      return `${formatGbp(view.checked.report.totalPayableGbp)} total amount payable`;
    default:
      return "";
  }
}

const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** The finance check (#155): a short card, and the form with the full answer in the large window. */
export function FinanceCard({ number }: { number: number }) {
  const check = useFinanceCheck();
  const { view, missing, isStarted } = check;

  function card(open: OpenWindow) {
    const button = (Icon: Icon, words: string, isMain: boolean, field?: Field) => (
      <OpenButton
        Icon={Icon}
        isMain={isMain}
        onOpen={(event) => {
          // The window first: nothing in a closed one can take the focus.
          open(event);
          if (field) document.getElementById(check.idOf(field))?.focus();
        }}
      >
        {words}
      </OpenButton>
    );
    const changeTheFigures = button(PencilIcon, "Change the figures", false);

    switch (view.kind) {
      case "waiting":
        return (
          <>
            <Head title="Finance check" />
            <Waiting {...CHECKING} />
          </>
        );
      case "failed": {
        const limit = limitWithFigures(view);
        return (
          <>
            {limit ? (
              <>
                <Head title="Finance check" />
                <LimitLine limit={limit} isAlert={false} />
              </>
            ) : (
              <Head isWrong title={FAILED} text={STILL_THERE} />
            )}
            <div className={BUTTONS_CLASS}>
              <OpenButton
                Icon={RetryIcon}
                isMain
                onOpen={(event) => {
                  open(event, "result");
                  void check.check();
                }}
              >
                Try again
              </OpenButton>
              {changeTheFigures}
            </div>
          </>
        );
      }
      case "wrong": {
        const count = view.problems.size;
        const [first] = view.problems.keys();
        return (
          <>
            <Head
              isWrong
              title={wrongTitle(count)}
              text={`${count === 1 ? "It" : "They"} cannot be right, so we have no total yet.`}
            />
            <div className={BUTTONS_CLASS}>
              {button(PencilIcon, "Correct the figures", true, first)}
            </div>
          </>
        );
      }
      case "answer": {
        const { report } = view.checked;
        const missed = report.earlyEnd.paymentsMissed;
        const about = [whoPays(report), besideCashPrice(report)].filter(Boolean).join(" ");
        return (
          <>
            <Head
              title="Your finance check"
              text={isAbove(missed) ? `With ${plural(missed, "missed payment")}` : undefined}
            />
            {view.isChanged ? <ChangedNotice isOnCard /> : null}
            <ResultRoad
              report={report}
              headline={`${formatGbp(report.totalPayableGbp)} total amount payable`}
              about={about}
            />
            <Facts report={report} />
            <EndingNow report={report} isShort />
            {report.printedTotal && Number(report.printedTotal.differenceGbp) !== 0 ? (
              <Notice tone="warn" title={DIFFERENT}>
                <p>It says {formatGbp(report.printedTotal.totalGbp)}.</p>
              </Notice>
            ) : null}
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={ExpandIcon} isMain onOpen={(event) => open(event, "result")}>
                View details
              </OpenButton>
              {changeTheFigures}
            </div>
          </>
        );
      }
      default:
        if (isStarted) {
          return (
            <>
              <Head
                title="Finance check, not finished"
                text={
                  missing.length > 0
                    ? `Still to add: ${list.format(missing.map((field) => NEEDED[field]))}.`
                    : undefined
                }
              />
              <div className={BUTTONS_CLASS}>
                {missing.length > 0
                  ? button(PencilIcon, "Add the figures", true, missing[0])
                  : button(PencilIcon, "Change the figures", true)}
              </div>
            </>
          );
        }
        return (
          <>
            <div>
              <h2 className="text-text-primary text-xl leading-tight font-bold sm:text-2xl">
                Check a finance offer
              </h2>
              <p className="text-text-secondary mt-1.5 text-base leading-relaxed">
                PCP or hire purchase. You do not need a number plate.
              </p>
            </div>
            <ul className="flex flex-col gap-3">
              {POINTS.map(({ Icon, text }) => (
                <li key={text} className="text-text-primary flex items-start gap-3 text-base">
                  <Icon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
                  {text}
                </li>
              ))}
            </ul>
            <div className={BUTTONS_CLASS}>{button(SumsIcon, "Type in the figures", true)}</div>
          </>
        );
    }
  }

  return (
    <ToolCard
      name="Finance check"
      windowName="Check a finance offer"
      WindowIcon={SumsIcon}
      number={number}
      picture={view.kind === "empty" && !isStarted ? <FinanceStartPanel /> : null}
      said={spoken(view)}
      card={(open) => (
        <>
          {card(open)}
          {view.kind === "waiting" ? null : <FinanceNote />}
        </>
      )}
    >
      <FinanceTool check={check} />
    </ToolCard>
  );
}
