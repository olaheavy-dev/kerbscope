import { type ComponentType, type ReactNode, useRef, useState } from "react";

import { CARD_CLASS, CHIP_CLASS, MAIN_CHIP_CLASS, PANEL_CLASS } from "@/components/chat/ChatCards";
import { LargeWindow, type OpenWindow } from "@/components/DetailsDialog";
import {
  CalendarCheckIcon,
  ExpandIcon,
  LetterIcon,
  PencilIcon,
  RecordIcon,
  ScalesIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SumsIcon,
  WrenchIcon,
} from "@/components/Icons";
import { describeQuote } from "@/components/QuoteResult";
import { type QuoteSummary, QuoteTool } from "@/components/QuoteTool";
import { type RightsSummary, RightsTool } from "@/components/RightsTool";
import { formatMoney } from "@/lib/quote/money";
import { PRIVATE_SALE, rightsAnswer, STAGES } from "@/lib/rights/rights";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";
import { formatDate } from "@/lib/vehicles/dates";

type Icon = ComponentType<{ className?: string }>;
interface Row {
  Icon: Icon;
  name: string;
  value: string;
}

const NOTE_CLASS = "text-text-secondary text-sm leading-relaxed";
const BUTTONS_CLASS = "flex flex-col gap-2.5 sm:flex-row sm:flex-wrap";

function Intro({
  title,
  text,
  points,
}: {
  title: string;
  text: string;
  points: readonly { Icon: Icon; text: string }[];
}) {
  return (
    <>
      <div>
        <h2 className="text-text-primary text-xl leading-tight font-bold sm:text-2xl">{title}</h2>
        <p className="text-text-secondary mt-1.5 text-base leading-relaxed">{text}</p>
      </div>
      <ul className="flex flex-col gap-2.5">
        {points.map(({ Icon, text: point }) => (
          <li key={point} className="text-text-primary flex items-start gap-3 text-base">
            <Icon className="text-accent-primary mt-0.5 h-5 w-5 shrink-0" />
            {point}
          </li>
        ))}
      </ul>
    </>
  );
}

function Answer({
  Icon,
  tone,
  headline,
  rows,
}: {
  Icon: Icon;
  tone: AnswerTone;
  headline: string;
  rows: readonly Row[];
}) {
  return (
    <div className="border-border-primary overflow-hidden rounded-md border">
      <div className={`flex items-start gap-3 p-4 ${PANEL_CLASS[tone]}`}>
        <Icon className="text-text-primary mt-0.5 h-6 w-6 shrink-0" />
        <h2 className="text-text-primary min-w-0 text-xl leading-tight font-bold text-balance break-words sm:text-2xl">
          {headline}
        </h2>
      </div>
      {rows.length > 0 ? (
        <dl className="divide-border-primary bg-bg-primary divide-y px-4">
          {rows.map(({ Icon: RowIcon, name, value }) => (
            // The value goes below its name when both do not fit on one line.
            <div
              key={name}
              className="flex flex-wrap items-center gap-x-4 gap-y-0.5 py-2.5 text-base"
            >
              <dt className="text-text-primary flex min-w-0 items-center gap-3 font-semibold">
                <RowIcon className="text-text-secondary h-5 w-5 shrink-0" />
                {name}
              </dt>
              <dd className="text-text-primary ml-auto text-right tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function OpenButton({
  Icon,
  isMain = false,
  onOpen,
  children,
}: {
  Icon: Icon;
  isMain?: boolean;
  onOpen: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className={`${isMain ? MAIN_CHIP_CLASS : CHIP_CLASS} justify-center`}
    >
      <Icon className="h-5 w-5 shrink-0" />
      {children}
    </button>
  );
}

/** A card whose form is in the large window. What the person typed stays there when it closes. */
function ToolCard({
  name,
  number,
  said,
  card,
  children,
}: {
  name: string;
  number: number;
  /** For a screen reader, when a result arrives after the window closed. */
  said: string;
  card: (open: OpenWindow) => ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const title = `${name}${number > 1 ? ` ${number}` : ""}`;
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={title}
      className={`${CARD_CLASS} scroll-mt-16 outline-none`}
    >
      <LargeWindow
        title={title}
        keepsContent
        trigger={card}
        onClosed={() => {
          // The button that opened the window can be gone, because the card has a result now.
          const field = document.activeElement;
          if (!field || field === document.body) ref.current?.focus({ preventScroll: true });
        }}
      >
        {children}
      </LargeWindow>
      <p role="status" className="sr-only">
        {said}
      </p>
    </article>
  );
}

/** The figures that belong to the headline: the VAT when the VAT is wrong, and the total for the rest. */
function sumRows({ request, report }: NonNullable<QuoteSummary["checked"]>): Row[] {
  const isVat = report.result === "WrongVat";
  const ours = Number(isVat ? report.vatAmountGbp : report.totalGbp);
  const theirs = isVat ? request.statedVatGbp : request.statedTotalGbp;
  return [
    { Icon: SumsIcon, name: isVat ? "Our VAT" : "Our total", value: formatMoney(ours) },
    ...(theirs === null
      ? []
      : [{ Icon: WrenchIcon, name: "The quote", value: formatMoney(Number(theirs)) }]),
  ];
}

/** The quote check: a short card, and the form in the large window. It starts with the chat's car. */
export function QuoteCard({ plate, number }: { plate?: string; number: number }) {
  const [{ isStarted, checked, mot }, setSummary] = useState<QuoteSummary>({
    isStarted: false,
    checked: null,
    mot: null,
  });
  const isWrong = checked?.report.result === "WrongVat" || checked?.report.result === "WrongTotal";
  return (
    <ToolCard
      name="Garage quote"
      number={number}
      said={checked ? describeQuote(checked).heading : ""}
      card={(open) =>
        checked ? (
          <>
            <Answer
              Icon={isWrong ? ShieldAlertIcon : ShieldCheckIcon}
              tone={isWrong ? "attention" : "clear"}
              headline={describeQuote(checked).heading}
              rows={[
                ...sumRows(checked),
                ...(mot ? [{ Icon: RecordIcon, name: "Looks like an MOT item", value: mot }] : []),
              ]}
            />
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={ExpandIcon} isMain onOpen={() => open("result")}>
                View details
              </OpenButton>
              <OpenButton Icon={LetterIcon} onOpen={() => open("message")}>
                Message the garage
              </OpenButton>
              <OpenButton Icon={PencilIcon} onOpen={() => open()}>
                Change the quote
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              This checks the sums only. It does not say if the work is needed or if the price is
              fair.
            </p>
          </>
        ) : (
          <>
            <Intro
              title="What did the garage quote?"
              text="Type in the lines and we check them for you."
              points={[
                { Icon: SumsIcon, text: "The sums and the VAT" },
                { Icon: RecordIcon, text: "Each line, next to the car's last MOT" },
                { Icon: LetterIcon, text: "A message to the garage, if there is something to ask" },
              ]}
            />
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={WrenchIcon} isMain onOpen={() => open()}>
                {isStarted ? "Go on with the quote" : "Type in the quote"}
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              We cannot tell you if a price is fair. We do not save your quote.
            </p>
          </>
        )
      }
    >
      <QuoteTool firstPlate={plate} onSummary={setSummary} />
    </ToolCard>
  );
}

/** The headline and the facts of a rights check, or null when we have no answer to give. */
function describeRights(checked: RightsSummary["checked"]) {
  if (!checked) return null;
  if (checked.seller === "Private") {
    return { headline: PRIVATE_SALE.headline, rows: [], sections: "", tone: "neutral" as const };
  }
  const { report, received, payment, today } = checked;
  const answer = rightsAnswer(report, received, payment, today);
  if (!answer || !report.lastDayToReject) return null;
  const onFinance = payment === "HpFinance" || payment === "PcpFinance";
  const sections = STAGES.find(({ tier }) => tier === report.tier)
    ?.sources.map(({ name }) => name)
    .filter((name) => name.startsWith("section"))
    .join(" and ");
  return {
    headline: answer.headline,
    tone: report.tier === "ShortTermRightToReject" ? ("clear" as const) : ("neutral" as const),
    sections: sections ? `, ${sections}` : "",
    rows: [
      { Icon: CalendarCheckIcon, name: "You got the car", value: formatDate(received) },
      {
        Icon: CalendarCheckIcon,
        name:
          report.lastDayToReject < today ? "The 30 days ended on" : "Last day for a full refund",
        value: formatDate(report.lastDayToReject),
      },
      {
        Icon: ScalesIcon,
        name: "Who must pay",
        value: onFinance ? "The finance company" : "The dealer",
      },
    ],
  };
}

/** The rights check and the letter: a short card, and the questions in the large window. */
export function RightsCard({ plate, number }: { plate?: string; number: number }) {
  const [{ isStarted, checked }, setSummary] = useState<RightsSummary>({
    isStarted: false,
    checked: null,
  });
  const answer = describeRights(checked);
  return (
    <ToolCard
      name="Your rights"
      number={number}
      said={answer?.headline ?? ""}
      card={(open) =>
        answer ? (
          <>
            <Answer
              Icon={ScalesIcon}
              tone={answer.tone}
              headline={answer.headline}
              rows={answer.rows}
            />
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={ExpandIcon} isMain onOpen={() => open("result")}>
                View details
              </OpenButton>
              {checked?.seller === "Dealer" ? (
                <OpenButton Icon={LetterIcon} onOpen={() => open("letter")}>
                  Write the letter
                </OpenButton>
              ) : null}
              <OpenButton Icon={PencilIcon} onOpen={() => open()}>
                Change my answers
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              From the Consumer Rights Act 2015{answer.sections}. General information, not legal
              advice.
            </p>
          </>
        ) : (
          <>
            <Intro
              title="Bought a car with a fault?"
              text="Answer four questions and we show what the law says you can ask for."
              points={[
                { Icon: ScalesIcon, text: "If you can return the car, or ask for a free repair" },
                { Icon: CalendarCheckIcon, text: "Your last day to do it" },
                { Icon: LetterIcon, text: "A letter to the dealer, filled in for you" },
              ]}
            />
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={ScalesIcon} isMain onOpen={() => open()}>
                {isStarted ? "Go on with the questions" : "Answer four questions"}
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              From the Consumer Rights Act 2015. General information, not legal advice. We do not
              save your answers.
            </p>
          </>
        )
      }
    >
      <RightsTool plate={plate} onSummary={setSummary} />
    </ToolCard>
  );
}
