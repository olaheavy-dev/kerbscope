import { Fragment, type ReactNode } from "react";

import { AnswerDetails, TOPIC_ICON, TopicChoices } from "@/components/AnswerDetails";
import { CarAnswer } from "@/components/chat/CarAnswer";
import {
  CARD_CLASS,
  CHIP_CLASS,
  LINK_CLASS,
  RIGHT_PANEL_CLASS,
} from "@/components/chat/cardClasses";
import { againName, ErrorBox, LimitBox } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { EarlierFirst, EarlierRow } from "@/components/chat/EarlierQuestion";
import { GuideText, LeadWords, WORDS_CLASS } from "@/components/chat/GuideText";
import { HelpfulRow } from "@/components/chat/HelpfulRow";
import { WhoCanHelp } from "@/components/chat/WhoCanHelp";
import { LinkOutIcon, RetryIcon, ScalesIcon, WrenchIcon } from "@/components/Icons";
import { answerCar } from "@/lib/assistant/answerCard";
import { partsOf, splitLead } from "@/lib/assistant/lead";
import { NOT_ADVICE } from "@/lib/assistant/notes";
import { answerTitle, answerTopic, isTopicNeeded, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult, Failure } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { type Fault, fullDetails, MOT_RESULTS_GUIDE_URL } from "@/lib/vehicles/faults";
import { limitOf } from "@/lib/vehicles/limits";

export * from "@/components/chat/cardClasses";

/** Our own words about one MOT item, so no AI is needed. */
export function FaultAnswer({ fault, children }: { fault: Fault; children: ReactNode }) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <dl className="flex flex-col gap-3">
        {fullDetails(fault).map(([title, text]) => (
          <div key={title}>
            <dt className="text-text-primary text-base font-bold">{title}</dt>
            <dd className="text-text-primary max-w-[68ch] text-base leading-relaxed">{text}</dd>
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
  earlierQuestion,
  busy,
  onChoose,
  onRetry,
}: {
  question: string;
  plate?: string;
  result: AgentRunResult;
  /** The words of the question that `result.earlier` is about. */
  earlierQuestion?: string;
  busy: boolean;
  onChoose: (topic: HelpTopic) => void;
  onRetry: () => void;
}) {
  if (isTopicNeeded(result)) {
    return <TopicChoices question={question} disabled={busy} onChoose={onChoose} />;
  }
  const { card, earlier } = result;
  // The visitor has no car check left, so nothing was looked at, and the reply says only that.
  const limit = result.status === "LimitReached" ? limitOf(result.summary) : null;
  if (limit)
    return (
      <article aria-label="Answer">
        <LimitBox limit={limit} isAlert={false} />
      </article>
    );
  // A refusal keeps its plain form.
  const isInWords = !card && result.status === "Completed";
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      {earlier?.comesFirst ? <EarlierFirst fact={earlier} question={earlierQuestion} /> : null}
      {/* After an earlier fact, all that is left to say is what the records of an open car warn of. */}
      {earlier?.comesFirst && !card ? null : isInWords ? (
        <WordsPanel result={result} plate={plate} />
      ) : (
        <>
          <div>
            <h2 className="text-text-primary text-lg font-bold">{answerTitle(result)}</h2>
            {/* A question can name another car, so the answer always says which one it is about. */}
            {card?.car ? (
              <p className="text-text-secondary text-sm">{answerCar(card.car)}</p>
            ) : plate ? (
              <p className="text-text-secondary text-sm">About {plate}</p>
            ) : null}
          </div>
          {card ? (
            <CarAnswer card={card} guides={result.guides} />
          ) : (
            <p className="text-text-primary max-w-[68ch] text-base leading-relaxed break-words whitespace-pre-line">
              {result.summary}
            </p>
          )}
        </>
      )}
      {result.draftLetter ? (
        <div className="border-status-warning/50 bg-bg-primary rounded-md border p-4">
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
      {earlier && !earlier.comesFirst ? (
        <EarlierRow fact={earlier} question={earlierQuestion} />
      ) : null}
      {isFromLaw(result) ? <p className="text-text-secondary text-sm">{NOT_ADVICE}</p> : null}
      <AnswerDetails result={result} />
      {result.status === "EvidenceUnavailable" ? (
        <RetryButton busy={busy} onRetry={onRetry} />
      ) : null}
      <HelpfulRow result={result} />
      <PersonAfter result={result} />
    </article>
  );
}

/**
 * An answer that names an Act. The API sends one of these sources only when the answer is about a buyer's rights: it
 * leaves the law out of the answers about a car's records or a quote.
 */
const isFromLaw = ({ status, citations }: AgentRunResult) =>
  status === "Completed" &&
  citations.some(({ canonicalUrl }) => canonicalUrl.startsWith("https://www.legislation.gov.uk/"));

const SourceLine = ({ children }: { children: string }) => (
  <p className="text-text-secondary max-w-[68ch] text-sm">{children}</p>
);

/**
 * An answer in words on a blue panel: its first sentence large, and the rest in the usual size. The passages of our
 * sources come last, each with its link.
 */
function WordsPanel({ result, plate }: { result: AgentRunResult; plate?: string }) {
  const topic = answerTopic(result);
  const Icon = topic ? TOPIC_ICON[topic] : null;
  const { parts, guides } = partsOf(result);
  const [first, ...others] = parts;
  const { lead, rest } = splitLead(first?.text ?? "", first?.source !== undefined);
  return (
    <div
      className={`flex flex-col gap-2 rounded-md p-4 break-words sm:p-5 forced-colors:border ${RIGHT_PANEL_CLASS}`}
    >
      <div>
        <h2 className="text-text-primary flex items-center gap-2.5 text-base font-bold">
          {Icon ? <Icon className="text-accent-primary h-5.5 w-5.5 shrink-0" /> : null}
          {answerTitle(result)}
        </h2>
        {plate ? <p className="text-text-secondary text-sm">About {plate}</p> : null}
      </div>
      {first?.source ? <SourceLine>{first.source}</SourceLine> : null}{" "}
      {lead ? <LeadWords>{lead}</LeadWords> : null}{" "}
      {rest ? <p className={WORDS_CLASS}>{rest}</p> : null}
      {others.map(({ source, text }) => (
        <Fragment key={source}>
          {" "}
          {source ? <SourceLine>{source}</SourceLine> : null} <p className={WORDS_CLASS}>{text}</p>
        </Fragment>
      ))}
      {guides.map((guide, index) => (
        <GuideText key={guide.factId} guide={guide} isFirst={!first && index === 0} />
      ))}
    </div>
  );
}

/** Who can help after an answer in words. A reply that is off topic never gets here. */
function PersonAfter({ result }: { result: AgentRunResult }) {
  const { status } = result;
  const agent = result.handoff.toAgentId;
  // The only refusal that asks for the person's approval is the one for "send it for me".
  const wantsUsToSend = status === "PolicyBlocked" && result.requiresHumanApproval;
  const isRights = agent === "consumer-rights-specialist" && status === "Completed";
  // Words typed in the chat never tell us that the seller is a dealer.
  if (wantsUsToSend || isRights) return <WhoCanHelp about="seller" />;
  // Other endings, such as a limit on car checks, say nothing about the car's records.
  const isAboutRecords = status === "Completed" || status === "EvidenceUnavailable";
  if (agent !== "mot-history-analyst" || !isAboutRecords) return null;
  return <WhoCanHelp about="records" isClosed={status === "Completed"} />;
}

function RetryButton({
  subject,
  busy,
  onRetry,
}: {
  subject?: string;
  busy: boolean;
  onRetry: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={againName(subject)}
      onClick={onRetry}
      disabled={busy}
      className={`${CHIP_CLASS} self-start`}
    >
      <RetryIcon />
      Try again
    </button>
  );
}

/** A question in the name of a button. A long one is cut, because a screen reader reads all of a name. */
const quoted = (question: string) =>
  `“${question.length > 60 ? `${question.slice(0, 60).trimEnd()}…` : question}”`;

export function FailedAnswer({
  question,
  failed,
  reference,
  busy,
  onRetry,
}: {
  question: string;
  /** Words alone are the API's refusal, such as a limit. */
  failed: Failure | string;
  /** From the API, when it sent one. */
  reference?: string;
  busy: boolean;
  onRetry: () => void;
}) {
  const subject = quoted(question);
  if (typeof failed !== "string")
    return (
      <article aria-label="Answer">
        <ErrorBox
          failed={failed}
          reference={reference}
          subject={subject}
          busy={busy}
          onRetry={onRetry}
        />
      </article>
    );
  const limit = limitOf(failed);
  if (limit)
    return (
      <article aria-label="Answer">
        <LimitBox limit={limit} subject={subject} busy={busy} onRetry={onRetry} />
      </article>
    );
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <p role="alert" className="text-text-primary text-base">
        {failed}
      </p>
      {reference ? <ErrorReference value={reference} subject={subject} /> : null}
      <RetryButton subject={subject} busy={busy} onRetry={onRetry} />
    </article>
  );
}
