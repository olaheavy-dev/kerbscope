import { type Ref, useId } from "react";

import { WhoCanHelp } from "@/components/chat/WhoCanHelp";
import { ChevronDownIcon } from "@/components/Icons";
import type { Seller } from "@/lib/help/entries";
import {
  LAW_WORDS,
  LIMITS,
  PRIVATE_SALE,
  type RightsAnswer,
  STAGES,
  type Source,
  type Statement,
  rightsAnswer,
} from "@/lib/rights/rights";
import type { PaymentMethod, RightsReport } from "@/lib/rights/rightsForm";
import { formatDate } from "@/lib/vehicles/dates";

export type CheckedRights =
  | { seller: "Private" }
  | {
      seller: "Dealer";
      report: RightsReport;
      received: string;
      noticed: string;
      payment: PaymentMethod;
      /** The day in the UK when the person asked. */
      today: string;
    };

const LINK_CLASS = "text-text-link inline-flex min-h-11 items-center underline underline-offset-4";
const CARD_CLASS = "border-border-primary bg-bg-secondary rounded-lg border p-5 sm:p-6";

export function SourceLinks({ sources }: { sources: readonly Source[] }) {
  return (
    <span className="text-text-secondary flex flex-wrap items-center gap-x-4 text-sm">
      {sources.map(({ name, href }) => (
        <a key={name} href={href} className={LINK_CLASS}>
          {name.charAt(0).toUpperCase() + name.slice(1)}
        </a>
      ))}
    </span>
  );
}

function Statements({ statements }: { statements: readonly Statement[] }) {
  return (
    <ul className="grid">
      {statements.map(({ text, sources }) => (
        <li key={text} className="border-border-primary flex flex-col gap-1 border-t py-3">
          <span className="text-text-primary max-w-[68ch] text-base leading-relaxed">{text}</span>
          <SourceLinks sources={sources} />
        </li>
      ))}
    </ul>
  );
}

const CHEVRON_CLASS =
  "text-text-secondary h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none";
const SUMMARY_CLASS =
  "flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden";

/** The three time limits. After a check, the person's own place says so in words, and the rest is closed. */
export function TimeLimits({ report, today }: { report: RightsReport | null; today: string }) {
  const id = useId();
  const { lastDayToReject, lastDayOfSixMonths } = report ?? {};
  // The six month date is about when the fault shows, not about when the person asks.
  const limits = [
    lastDayToReject ? `Until ${formatDate(lastDayToReject)}` : null,
    lastDayOfSixMonths ? `For a fault that shows by ${formatDate(lastDayOfSixMonths)}` : null,
    lastDayOfSixMonths ? `For a fault that shows after ${formatDate(lastDayOfSixMonths)}` : null,
  ];
  const isLate =
    report?.tier === "SixMonthRepairOrReplace" &&
    Boolean(lastDayOfSixMonths && lastDayOfSixMonths < today);
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-text-primary text-xl font-bold">
        The three time limits
      </h2>
      <ol className="mt-4 grid gap-4">
        {STAGES.map(({ tier, name, text, sources }, index) => {
          const isHere = report?.tier === tier;
          const look = `bg-bg-secondary rounded-lg ${
            isHere ? "outline-accent-primary outline-2" : "outline-border-primary outline-1"
          }`;
          const top = (
            // The heading holds the whole top, because a summary may hold a heading, but a span may not.
            <h3 className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-text-primary text-lg font-bold">{name}</span>
                {isHere ? (
                  <span className="bg-accent-primary text-text-inverse rounded-full px-3 py-1 text-sm font-bold">
                    {isLate ? "Your fault is covered here" : "You are here"}
                  </span>
                ) : null}
              </span>
              {limits[index] ? (
                <span className="text-text-primary text-sm font-semibold">{limits[index]}</span>
              ) : null}
            </h3>
          );
          const rest = (
            <>
              <p className="text-text-secondary text-base leading-relaxed">{text}</p>
              <SourceLinks sources={sources} />
            </>
          );
          return report ? (
            <li key={tier} aria-current={isHere ? "step" : undefined} className={look}>
              <details className="group">
                <summary
                  className={`${SUMMARY_CLASS} hover:bg-surface-hover rounded-lg px-5 py-3.5`}
                >
                  {top}
                  <ChevronDownIcon className={CHEVRON_CLASS} />
                </summary>
                <div className="flex flex-col gap-1 px-5 pb-3">{rest}</div>
              </details>
            </li>
          ) : (
            <li key={tier} className={`${look} flex flex-col gap-2 p-5`}>
              {top}
              {rest}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LawWords({ tier }: { tier: keyof typeof LAW_WORDS }) {
  return (
    <details className="border-border-primary group border-t">
      <summary className={`text-text-primary text-base font-bold ${SUMMARY_CLASS} py-2`}>
        Read the words of the law
        <ChevronDownIcon className={CHEVRON_CLASS} />
      </summary>
      <div className="flex flex-col gap-4 py-2">
        {LAW_WORDS[tier].map(({ name, href, words }) => (
          <figure key={name}>
            <blockquote
              cite={href}
              className="text-text-secondary max-w-[72ch] text-base leading-relaxed"
            >
              {words}
            </blockquote>
            <figcaption className="text-sm">
              <a href={href} className={LINK_CLASS}>
                Consumer Rights Act 2015, {name}
              </a>
            </figcaption>
          </figure>
        ))}
      </div>
    </details>
  );
}

/** Who else can owe the person money, by how they paid. */
function PaymentRow({ title, hint, isOpen, statements }: NonNullable<RightsAnswer["payment"]>) {
  return (
    <details open={isOpen} className="border-border-primary group border-t">
      <summary className={`${SUMMARY_CLASS} py-2.5`}>
        <span className="min-w-0">
          <span className="text-text-primary block text-base font-bold">{title}</span>
          <span className="text-text-secondary mt-0.5 block text-sm">{hint}</span>
        </span>
        <ChevronDownIcon className={CHEVRON_CLASS} />
      </summary>
      <Statements statements={statements} />
    </details>
  );
}

export function RightsResult({
  checked,
  headingRef,
}: {
  checked: CheckedRights;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const id = useId();
  const isDealer = checked.seller === "Dealer";
  const answer: RightsAnswer | null = isDealer
    ? rightsAnswer(checked.report, checked.received, checked.payment, checked.today)
    : PRIVATE_SALE;
  if (!answer) return null;
  const tier = isDealer ? checked.report.tier : null;

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`${CARD_CLASS} flex scroll-mt-16 flex-col gap-5`}
    >
      <h2
        id={`${id}-title`}
        ref={headingRef}
        data-part="result"
        tabIndex={-1}
        className="text-text-primary max-w-[30ch] scroll-mt-5 text-2xl leading-tight font-bold text-balance outline-none sm:text-3xl"
      >
        {answer.headline}
      </h2>
      <Statements statements={answer.statements} />
      {tier && tier !== "PrivateSaleExcluded" ? (
        <div>
          {answer.payment ? <PaymentRow {...answer.payment} /> : null}
          <LawWords tier={tier} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * When the dealer rules may not help, and who to ask. Always there, also when we have no answer.
 * Two parts of the grid in RightsTool.
 */
export function RightsNotes({
  seller,
  payment,
  isBesideAnswer,
}: {
  seller: Seller;
  payment?: PaymentMethod;
  /** On a laptop, the answer fills three rows on the left. Who to ask then follows the letter on the right. */
  isBesideAnswer: boolean;
}) {
  const id = useId();
  return (
    <>
      <section aria-labelledby={`${id}-limits`} className="min-w-0 lg:col-start-1">
        <h2 id={`${id}-limits`} className="text-text-primary mb-3 text-xl font-bold">
          When these rules may not help
        </h2>
        <Statements statements={LIMITS} />
      </section>
      <div
        className={`flex min-w-0 flex-col gap-3 lg:col-start-2 ${isBesideAnswer ? "lg:row-span-2 lg:row-start-3" : ""}`}
      >
        <WhoCanHelp about="seller" seller={seller} payment={payment} />
        <p className="text-text-secondary text-base leading-relaxed">
          This is general information. It is not legal advice, and we do not know your full story.
        </p>
      </div>
    </>
  );
}
