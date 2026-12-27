import Link from "next/link";
import type { ReactNode } from "react";

import { AnswerDetails, TopicChoices } from "@/components/AnswerDetails";
import { LinkOutIcon, RetryIcon, ScalesIcon, WrenchIcon } from "@/components/Icons";
import { QuoteTool } from "@/components/QuoteTool";
import { RightsTool } from "@/components/RightsTool";
import { VatHelp } from "@/components/VatHelp";
import { answerTitle, isTopicNeeded, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";
import type { AnswerTone } from "@/lib/vehicles/buyerAnswer";
import { formatDate } from "@/lib/vehicles/dates";
import { type Fault, fullDetails, MOT_RESULTS_GUIDE_URL } from "@/lib/vehicles/faults";
import type { SeverityTone } from "@/lib/vehicles/severity";

export const CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-5";
export const CHIP_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60";
export const MAIN_CHIP_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-bold disabled:cursor-default disabled:opacity-60";
/** The tinted panel that holds a card's answer. */
export const PANEL_CLASS: Record<AnswerTone, string> = {
  clear: "bg-accent-soft",
  attention: "bg-status-warning/10",
  warning: "bg-status-danger/10",
  neutral: "bg-bg-tertiary",
};
export const SEVERITY_TILE_CLASS: Record<SeverityTone, string> = {
  danger: "bg-status-danger/10",
  warning: "bg-status-warning/10",
  neutral: "bg-bg-tertiary",
};
export const LINK_CLASS =
  "text-text-link inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4";

/** Our own words about one MOT item, so no AI is needed. */
export function FaultAnswer({ fault, children }: { fault: Fault; children: ReactNode }) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <dl className="flex flex-col gap-3">
        {fullDetails(fault).map(([title, text]) => (
          <div key={title}>
            <dt className="text-text-primary text-base font-bold">{title}</dt>
            <dd className="text-text-primary text-base leading-relaxed">{text}</dd>
          </div>
        ))}
      </dl>
      {children ? <div>{children}</div> : null}
      <p className="text-text-secondary text-sm">
        From the MOT on {formatDate(fault.completedDate)}.{" "}
        <a
          href={MOT_RESULTS_GUIDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASS}
        >
          What MOT results mean, on GOV.UK
          <LinkOutIcon />
        </a>
      </p>
    </article>
  );
}

/** The quote check, filled in with the car that the chat is about. */
export function QuoteCard({ plate, number }: { plate?: string; number: number }) {
  return (
    <article aria-label={`Garage quote${number > 1 ? ` ${number}` : ""}`} className={CARD_CLASS}>
      <QuoteTool
        inChat
        firstPlate={plate}
        intro={
          <div>
            <h2 className="text-text-primary text-xl font-bold sm:text-2xl">
              What did the garage quote?
            </h2>
            <p className="text-text-secondary mt-1 text-base leading-relaxed">
              Type in the lines. We check the sums and the VAT. With the number plate, we also
              compare each line with the last MOT. Then we can draft a message to the garage. We
              cannot tell you if a price is fair.
            </p>
            <Link href="/quote" className={LINK_CLASS}>
              Open an empty form on a full page
            </Link>
          </div>
        }
        help={<VatHelp inChat />}
      />
    </article>
  );
}

/** The rights check and the letter. The letter starts with the car that the chat is about. */
export function RightsCard({ plate, number }: { plate?: string; number: number }) {
  return (
    <article aria-label={`Your rights${number > 1 ? ` ${number}` : ""}`} className={CARD_CLASS}>
      <RightsTool
        inChat
        plate={plate}
        intro={
          <div>
            <h2 className="text-text-primary text-xl font-bold sm:text-2xl">
              Bought a car with a fault?
            </h2>
            <p className="text-text-secondary mt-1 text-base leading-relaxed">
              Answer four questions to see your rights under the Consumer Rights Act 2015. Then we
              can fill in a letter for you.
              {plate ? ` The letter starts with ${plate}. You can change it.` : ""}
            </p>
            <Link href="/rights" className={LINK_CLASS}>
              Open an empty form on a full page
            </Link>
          </div>
        }
      />
    </article>
  );
}

export function LetterAnswer({
  busy,
  onQuote,
  onRights,
}: {
  busy: boolean;
  onQuote: () => void;
  onRights: () => void;
}) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <p className="text-text-primary text-base leading-relaxed">
        Who is it for? We fill it in from your answers, and you send it yourself.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <button type="button" disabled={busy} onClick={onRights} className={CHIP_CLASS}>
          <ScalesIcon />
          The dealer or finance company
        </button>
        <button type="button" disabled={busy} onClick={onQuote} className={CHIP_CLASS}>
          <WrenchIcon />
          The garage
        </button>
      </div>
    </article>
  );
}

export function AssistantAnswer({
  question,
  plate,
  result,
  busy,
  onChoose,
  onRetry,
}: {
  question: string;
  plate?: string;
  result: AgentRunResult;
  busy: boolean;
  onChoose: (topic: HelpTopic) => void;
  onRetry: () => void;
}) {
  if (isTopicNeeded(result)) {
    return <TopicChoices question={question} disabled={busy} onChoose={onChoose} />;
  }
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <div>
        <h2 className="text-text-primary text-lg font-bold">{answerTitle(result)}</h2>
        {/* A question can name another car, so the answer always says which one it is about. */}
        {plate ? <p className="text-text-secondary text-sm">About {plate}</p> : null}
      </div>
      <p className="text-text-primary text-base leading-relaxed break-words whitespace-pre-line">
        {result.summary}
      </p>
      {result.draftLetter ? (
        <div className="border-status-warning/50 bg-bg-primary rounded-md border p-3.5">
          <p className="text-status-warning text-base font-bold">
            Check this letter before you send it
          </p>
          {result.approvalNote ? (
            <p className="text-text-secondary mt-1 text-sm">{result.approvalNote}</p>
          ) : null}
          <p className="text-text-primary mt-2 text-base leading-relaxed whitespace-pre-wrap">
            {result.draftLetter}
          </p>
        </div>
      ) : null}
      <AnswerDetails result={result} />
      {result.status === "EvidenceUnavailable" ? (
        <RetryButton busy={busy} onRetry={onRetry} />
      ) : null}
    </article>
  );
}

function RetryButton({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  return (
    <button type="button" onClick={onRetry} disabled={busy} className={`${CHIP_CLASS} self-start`}>
      <RetryIcon />
      Try again
    </button>
  );
}

export function FailedAnswer({
  busy,
  onRetry,
  children,
}: {
  busy: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <p role="alert" className="text-status-danger text-base">
        {children}
      </p>
      <RetryButton busy={busy} onRetry={onRetry} />
    </article>
  );
}
