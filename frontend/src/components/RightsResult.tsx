import { type Ref, useId } from "react";

import { ChevronDownIcon } from "@/components/Icons";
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

function SourceLinks({ sources }: { sources: readonly Source[] }) {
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

function Statements({
  statements,
  isWide = false,
}: {
  statements: readonly Statement[];
  /** Two columns where there is room. */
  isWide?: boolean;
}) {
  return (
    <ul className={`grid ${isWide ? "lg:grid-cols-2 lg:gap-x-16" : ""}`}>
      {statements.map(({ text, sources }) => (
        <li key={text} className="border-border-primary flex flex-col gap-1 border-t py-3">
          <span className="text-text-primary max-w-[68ch] text-base leading-relaxed">{text}</span>
          <SourceLinks sources={sources} />
        </li>
      ))}
    </ul>
  );
}

/** The three time limits. After a check, the person's own place says so in words. */
export function TimeLimits({
  report,
  today,
  isWide,
}: {
  report: RightsReport | null;
  today: string;
  isWide: boolean;
}) {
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
      <ol className={`mt-4 grid gap-4 ${isWide ? "md:grid-cols-3" : ""}`}>
        {STAGES.map(({ tier, name, text, sources }, index) => {
          const isHere = report?.tier === tier;
          return (
            <li
              key={tier}
              aria-current={isHere ? "step" : undefined}
              className={`bg-bg-secondary flex flex-col gap-2 rounded-lg p-5 ${
                isHere ? "outline-accent-primary outline-2" : "outline-border-primary outline-1"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-text-primary text-lg font-bold">{name}</h3>
                {isHere ? (
                  <span className="bg-accent-primary text-text-inverse rounded-full px-3 py-1 text-sm font-bold">
                    {isLate ? "Your fault is covered here" : "You are here"}
                  </span>
                ) : null}
              </div>
              {limits[index] ? (
                <p className="text-text-primary text-sm font-semibold">{limits[index]}</p>
              ) : null}
              <p className="text-text-secondary text-base leading-relaxed">{text}</p>
              <div className="mt-auto pt-1">
                <SourceLinks sources={sources} />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function LawWords({ tier }: { tier: keyof typeof LAW_WORDS }) {
  return (
    <details className="border-border-primary group border-t pt-2">
      <summary className="text-text-primary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
        Read the words of the law
        <ChevronDownIcon className="text-text-secondary h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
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

export function RightsResult({
  checked,
  headingRef,
  isWide,
}: {
  checked: CheckedRights;
  headingRef: Ref<HTMLHeadingElement>;
  isWide: boolean;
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
        tabIndex={-1}
        className="text-text-primary max-w-[30ch] text-2xl leading-tight font-bold text-balance outline-none sm:text-3xl"
      >
        {answer.headline}
      </h2>
      <Statements isWide={isWide} statements={answer.statements} />
      {tier && tier !== "PrivateSaleExcluded" ? <LawWords tier={tier} /> : null}
    </section>
  );
}

/** When the dealer rules may not help, and who to ask. In the chat, shown once the person asked, also when we have no answer. */
export function RightsNotes({ isWide }: { isWide: boolean }) {
  const id = useId();
  return (
    <div
      className={`grid items-start ${isWide ? "gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16" : "gap-6"}`}
    >
      <section aria-labelledby={`${id}-limits`}>
        <h2 id={`${id}-limits`} className="text-text-primary mb-3 text-xl font-bold">
          When these rules may not help
        </h2>
        <Statements statements={LIMITS} />
      </section>
      <section aria-labelledby={`${id}-help`}>
        <h2 id={`${id}-help`} className="text-text-primary mb-3 text-xl font-bold">
          Free help from a person
        </h2>
        <p className="text-text-secondary text-base leading-relaxed">
          This is general information. It is not legal advice, and we do not know your full story.
        </p>
        <ul className="mt-2 flex flex-col text-base">
          {[
            {
              name: "Citizens Advice, for England and Wales",
              href: "https://www.citizensadvice.org.uk/consumer/",
            },
            { name: "Advice Direct Scotland", href: "https://www.consumeradvice.scot/" },
            {
              name: "Consumerline, for Northern Ireland",
              href: "https://www.nidirect.gov.uk/contacts/consumerline",
            },
          ].map(({ name, href }) => (
            <li key={href}>
              <a
                href={href}
                className="text-text-link inline-flex min-h-11 items-center underline underline-offset-4"
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
