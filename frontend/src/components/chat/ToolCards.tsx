import { type ComponentType, type MouseEvent, type ReactNode, useRef, useState } from "react";

import {
  CHIP_CLASS,
  MAIN_CHIP_CLASS,
  PANEL_CLASS,
  RIGHT_PANEL_CLASS,
} from "@/components/chat/ChatCards";
import { QuotePanel, RightsPanel } from "@/components/chat/ToolPictures";
import { Waiting } from "@/components/chat/Waiting";
import { WhoCanHelp } from "@/components/chat/WhoCanHelp";
import { LargeWindow, type OpenWindow } from "@/components/DetailsDialog";
import { LimitLine } from "@/components/ErrorBox";
import {
  CalendarCheckIcon,
  ExpandIcon,
  LetterIcon,
  PencilIcon,
  RecordIcon,
  ScalesIcon,
  SumsIcon,
  WrenchIcon,
} from "@/components/Icons";
import { describeQuote, QUOTE_LOOK } from "@/components/QuoteResult";
import { CHANGED_QUOTE, type QuoteSummary, QuoteTool } from "@/components/QuoteTool";
import { Notice } from "@/components/FinanceAnswer";
import { SourceLinks } from "@/components/RightsResult";
import { type RightsSummary, RightsTool, type RightsToolHandle } from "@/components/RightsTool";
import { formatMoney } from "@/lib/quote/money";
import { PRIVATE_SALE, rightsAnswer, rightsInShort } from "@/lib/rights/rights";
import { formatDate } from "@/lib/vehicles/dates";
import { limitOf } from "@/lib/vehicles/limits";

type Icon = ComponentType<{ className?: string }>;
interface Row {
  Icon: Icon;
  name: string;
  value: string;
}

const NOTE_CLASS = "text-text-secondary max-w-[68ch] text-sm leading-relaxed";
export const BUTTONS_CLASS = "flex flex-col gap-2.5 sm:flex-row sm:flex-wrap";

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
        <p className="text-text-secondary mt-1.5 max-w-[68ch] text-base leading-relaxed">{text}</p>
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
  panelClass,
  headline,
  rows,
}: {
  Icon: Icon;
  panelClass: string;
  headline: string;
  rows: readonly Row[];
}) {
  return (
    <div className="border-border-primary overflow-hidden rounded-md border">
      <div className={`flex items-start gap-3 p-4 ${panelClass}`}>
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
              <dd className="text-text-primary ml-auto text-right">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

export function OpenButton({
  Icon,
  isMain = false,
  onOpen,
  children,
}: {
  Icon: Icon;
  isMain?: boolean;
  onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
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

/** What happened to a check, for a person who closed the window before it ended. */
function CheckState({
  checking,
  failure,
  title,
  text,
}: {
  checking: boolean;
  failure: string | null;
  title: string;
  text: string;
}) {
  if (checking) return <Waiting title={title} text={text} />;
  if (!failure) return null;
  const limit = limitOf(failure);
  return limit ? (
    <LimitLine limit={limit} isAlert={false} />
  ) : (
    <p className="text-status-danger text-base font-medium">{failure}</p>
  );
}

/** A card whose form is in the large window. What the person typed stays there when it closes. */
export function ToolCard({
  name,
  windowName = name,
  WindowIcon,
  number,
  said,
  picture,
  card,
  children,
}: {
  name: string;
  /** For a window whose title is not the name of the card. */
  windowName?: string;
  WindowIcon?: Icon;
  number: number;
  /** For a screen reader, when a result arrives after the window closed. */
  said: string;
  /** Before there is a result. */
  picture?: ReactNode;
  card: (open: OpenWindow) => ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const numbered = (words: string) => `${words}${number > 1 ? ` ${number}` : ""}`;
  const title = numbered(windowName);
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-label={numbered(name)}
      className="border-border-primary bg-bg-secondary @container min-w-0 scroll-mt-16 rounded-lg border outline-none"
    >
      <div className="flex flex-col @xl:flex-row">
        {picture}
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-6">
          <LargeWindow
            title={
              WindowIcon ? (
                <span className="flex items-center gap-3">
                  <WindowIcon className="text-accent-primary h-6 w-6 shrink-0" />
                  {title}
                </span>
              ) : (
                title
              )
            }
            keepsContent
            trigger={card}
            onClosed={() => {
              // The button that opened the window can be gone, because the card has a result now.
              const field = document.activeElement;
              // Chrome can still name a part of the closed window here.
              const isLost =
                !field || field === document.body || field.closest("dialog:not([open])");
              if (isLost) ref.current?.focus({ preventScroll: true });
            }}
          >
            {children}
          </LargeWindow>
          <p role="status" className="sr-only">
            {said}
          </p>
        </div>
      </div>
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

const CHECKING_QUOTE = "Checking the quote";
const CHECKING_RIGHTS = "Checking your rights";

/** The quote check: a short card, and the form in the large window. It starts with the chat's car. */
export function QuoteCard({
  plate,
  number,
  hint,
}: {
  plate?: string;
  number: number;
  /** Shows until there is a result. */
  hint?: ReactNode;
}) {
  const [{ isStarted, checking, failure, checked, isOld, mot }, setSummary] =
    useState<QuoteSummary>({
      isStarted: false,
      checking: false,
      failure: null,
      checked: null,
      isOld: false,
      mot: null,
    });
  const look = checked ? QUOTE_LOOK[checked.report.result] : null;
  const words = checked ? describeQuote(checked) : null;
  return (
    <ToolCard
      name="Garage quote"
      number={number}
      said={
        checking
          ? CHECKING_QUOTE
          : (failure ??
            (isOld ? `${CHANGED_QUOTE.title}. ${CHANGED_QUOTE.cardText}` : (words?.heading ?? "")))
      }
      // An old answer is still a result, so the drawing of an empty card does not come back.
      picture={checked && words && look ? null : <QuotePanel />}
      card={(open) =>
        checked && words && look ? (
          <>
            {/* A second check that still runs, or gave no answer, shows above the old one. */}
            <CheckState
              checking={checking}
              failure={failure}
              title={CHECKING_QUOTE}
              text="The lines, the VAT and the total."
            />
            {isOld ? (
              <Notice tone="plain" title={CHANGED_QUOTE.title}>
                <p>{CHANGED_QUOTE.cardText}</p>
              </Notice>
            ) : null}
            <Answer
              Icon={look.Icon}
              panelClass={PANEL_CLASS[words.mayBeRounding ? "neutral" : look.tone]}
              headline={words.heading}
              rows={[
                ...sumRows(checked),
                ...(mot ? [{ Icon: RecordIcon, name: mot.name, value: mot.value }] : []),
              ]}
            />
            {[words.note, mot?.problem].filter(Boolean).map((note) => {
              const limit = limitOf(note!);
              return limit ? (
                <LimitLine key={note} limit={limit} isAlert={false} />
              ) : (
                <p key={note} className="text-text-primary text-base leading-relaxed">
                  {note}
                </p>
              );
            })}
            {/* The same key before and after the result, so that the main button stays the same element. A window that
                opened from it then gives it the focus back. */}
            <div key="buttons" className={BUTTONS_CLASS}>
              <OpenButton Icon={ExpandIcon} isMain onOpen={(event) => open(event, "result")}>
                View details
              </OpenButton>
              {/* What to ask depends on the last MOT, so the message comes after it. */}
              {/* An old answer offers no message: it would be about figures that have changed. */}
              {mot?.isReading || isOld ? null : (
                <OpenButton Icon={LetterIcon} onOpen={(event) => open(event, "message")}>
                  Write a message
                </OpenButton>
              )}
              <OpenButton Icon={PencilIcon} onOpen={(event) => open(event)}>
                Change the quote
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              This checks the arithmetic only. It does not say if the work is needed or if the price
              is fair.
            </p>
            {look.tone === "attention" && !words.mayBeRounding ? (
              <WhoCanHelp about="seller" seller="garage" />
            ) : null}
          </>
        ) : (
          <>
            <Intro
              title="What did the garage quote?"
              text="Type in the lines and we check them for you."
              points={[
                { Icon: SumsIcon, text: "The total and the VAT" },
                { Icon: RecordIcon, text: "Each line, next to the car's last MOT" },
                { Icon: LetterIcon, text: "A message to the garage, if there is something to ask" },
              ]}
            />
            <CheckState
              checking={checking}
              failure={failure}
              title={CHECKING_QUOTE}
              text="The lines, the VAT and the total."
            />
            <div key="buttons" className={BUTTONS_CLASS}>
              <OpenButton Icon={WrenchIcon} isMain onOpen={(event) => open(event)}>
                {isStarted ? "Go on with the quote" : "Type in the quote"}
              </OpenButton>
            </div>
            {hint}
            <p className={NOTE_CLASS}>
              We cannot tell you if a price is fair, because we have no trusted source for repair
              prices. We do not save your quote.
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
    return {
      headline: PRIVATE_SALE.headline,
      rows: [],
      // The rule, and what the seller must still do. The window has the rest.
      notes: PRIVATE_SALE.statements.slice(0, 2),
      sources: ", section 2(2)",
      panelClass: PANEL_CLASS.neutral,
    };
  }
  const { report, received, payment, today } = checked;
  const answer = rightsAnswer(report, received, payment, today);
  const short = rightsInShort(report, received, payment, today);
  if (!answer || !short) return null;
  return {
    headline: answer.headline,
    panelClass: report.tier === "ShortTermRightToReject" ? RIGHT_PANEL_CLASS : PANEL_CLASS.neutral,
    notes: short.notes,
    sources: `, ${short.sources}`,
    rows: [
      { Icon: CalendarCheckIcon, name: "You got the car", value: formatDate(received) },
      {
        Icon: CalendarCheckIcon,
        name: short.thirtyDays.name,
        value: formatDate(short.thirtyDays.day),
      },
      { Icon: ScalesIcon, name: "Who to ask", value: short.whoToAsk },
    ],
  };
}

/** The rights check and the letter: a short card, and the questions in the large window. */
export function RightsCard({
  plate,
  number,
  hint,
}: {
  plate?: string;
  number: number;
  /** Shows until there is a result. */
  hint?: ReactNode;
}) {
  const [{ isStarted, checking, failure, checked }, setSummary] = useState<RightsSummary>({
    isStarted: false,
    checking: false,
    failure: null,
    checked: null,
  });
  const tool = useRef<RightsToolHandle>(null);
  const answer = describeRights(checked);
  return (
    <ToolCard
      name="Your rights"
      number={number}
      said={checking ? CHECKING_RIGHTS : (failure ?? answer?.headline ?? "")}
      picture={answer ? null : <RightsPanel />}
      card={(open) =>
        answer ? (
          <>
            <Answer
              Icon={ScalesIcon}
              panelClass={answer.panelClass}
              headline={answer.headline}
              rows={answer.rows}
            />
            {answer.notes.map(({ text, sources }) => (
              <div key={text}>
                <p className="text-text-primary text-base leading-relaxed">{text}</p>
                <SourceLinks sources={sources} />
              </div>
            ))}
            <div className={BUTTONS_CLASS}>
              <OpenButton
                Icon={ExpandIcon}
                isMain
                onOpen={(event) => {
                  tool.current?.show("result");
                  open(event, "result");
                }}
              >
                View details
              </OpenButton>
              {checked?.seller === "Dealer" ? (
                <OpenButton
                  Icon={LetterIcon}
                  onOpen={(event) => {
                    tool.current?.show("letter");
                    open(event, "letter");
                  }}
                >
                  Write the letter
                </OpenButton>
              ) : null}
              <OpenButton
                Icon={PencilIcon}
                onOpen={(event) => {
                  // The window first: nothing in a closed one can take the focus.
                  open(event);
                  tool.current?.show("answers");
                }}
              >
                Change my answers
              </OpenButton>
            </div>
            <p className={NOTE_CLASS}>
              From the Consumer Rights Act 2015{answer.sources}. General information, not legal
              advice.
            </p>
            <WhoCanHelp
              about="seller"
              seller={checked?.seller === "Dealer" ? "dealer" : "private"}
              payment={checked?.seller === "Dealer" ? checked.payment : undefined}
            />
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
            <CheckState
              checking={checking}
              failure={failure}
              title={CHECKING_RIGHTS}
              text="The dates and the time limits."
            />
            <div className={BUTTONS_CLASS}>
              <OpenButton Icon={ScalesIcon} isMain onOpen={(event) => open(event)}>
                {isStarted ? "Go on with the questions" : "Answer four questions"}
              </OpenButton>
            </div>
            {hint}
            <p className={NOTE_CLASS}>
              From the Consumer Rights Act 2015. General information, not legal advice. We do not
              save your answers.
            </p>
          </>
        )
      }
    >
      <RightsTool ref={tool} plate={plate} onSummary={setSummary} />
    </ToolCard>
  );
}
