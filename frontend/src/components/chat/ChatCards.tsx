import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { AnswerDetails, TopicChoices } from "@/components/AnswerDetails";
import {
  CarIcon,
  CardIcon,
  CheckIcon,
  CompareIcon,
  HelpIcon,
  LinkOutIcon,
  NotKnownIcon,
  RetryIcon,
  ScalesIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from "@/components/Icons";
import { QuoteTool } from "@/components/QuoteTool";
import { RightsTool } from "@/components/RightsTool";
import { VatHelp } from "@/components/VatHelp";
import { OtherMotItems, PART_ICON, SEVERITY_TEXT_CLASS } from "@/components/FaultCards";
import { motCheck, sourceNote } from "@/components/OtherChecks";
import { answerTitle, isTopicNeeded, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer, NOT_CHECKED_SENTENCE } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import {
  resolveMileageStatus,
  resolveUlezStatus,
  TFL_CHECKER_URL,
  todayInUk,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  faultDetails,
  latestFaults,
  MOT_RESULTS_GUIDE_URL,
  worstFirst,
} from "@/lib/vehicles/faults";
import { plainPlate } from "@/lib/vehicles/plate";
import { carRecall, RECALL_LINES } from "@/lib/vehicles/recalls";
import { severityTone } from "@/lib/vehicles/severity";
import { resolveVehicleVisual, VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";

export const CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-5";
export const CHIP_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60";
export const MAIN_CHIP_CLASS =
  "bg-cta-bg text-cta-ink hover:bg-cta-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-bold disabled:cursor-default disabled:opacity-60";
const LINK_CLASS =
  "text-text-link inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4";

/** The car page lists the rest. */
const MOST_ITEMS = 4;

/** What a buyer needs first. The car page holds everything else. */
export function CarResult({
  audit,
  busy,
  onAskFault,
  onCompare,
  onQuote,
  onRecalls,
  onRights,
}: {
  audit: VehicleAuditResponse;
  busy: boolean;
  onAskFault: (fault: Fault) => void;
  onRecalls: () => void;
  onCompare: () => void;
  onQuote: () => void;
  onRights: () => void;
}) {
  const { vehicle } = audit;
  const { tone, headline, reasons } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const faults = latestFaults(audit.motHistory);
  // Every serious item shows here, however many there are.
  const serious = faults.filter(({ severity }) => severityTone(severity) === "danger").length;
  const listed = worstFirst(faults).slice(0, Math.max(MOST_ITEMS, serious));
  const mot = motCheck(audit, todayInUk());
  const ulez = resolveUlezStatus(audit.verification);
  const { ulezReason } = audit.verification;
  const recall = carRecall(audit);
  const good = [
    resolveMileageStatus(audit) === "no_drop" ? "The mileage did not go down between tests." : null,
    // A fail, or records that disagree, must never sit beside a plain "valid until".
    mot.tone === "clear" && mot.until ? `The MOT is valid until ${formatDate(mot.until)}.` : null,
    recall === "none" ? RECALL_LINES.none : null,
  ].filter((text) => text !== null);
  const carPage = `/cases/${plainPlate(vehicle.registrationNumber)}`;

  return (
    <article aria-label={`Result for ${vehicle.registrationNumber}`} className={CARD_CLASS}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <figure className="w-52 max-w-full">
          <Image
            src={visual.image}
            width={600}
            height={338}
            alt=""
            loading="eager"
            sizes="13rem"
            className={VEHICLE_CUTOUT_IMAGE_CLASS}
          />
          <figcaption className="text-text-secondary text-xs">
            An illustration, not this car.
          </figcaption>
        </figure>
        <div className="min-w-0 flex-[1_1_18rem]">
          <p className="text-text-secondary text-sm">
            {carName(vehicle)}. {sourceNote(audit)}
          </p>
          <h2 className="text-text-primary mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
            <span data-testid="verdict-icon" data-tone={tone}>
              <Icon className={`mt-0.5 h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
            </span>
            {headline}
          </h2>
        </div>
      </div>
      {reasons.length > 0 ? (
        <ul
          aria-label="Why"
          className="text-text-primary flex list-disc flex-col gap-1.5 pl-5 text-base leading-relaxed"
        >
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
      {faults.length > 0 ? (
        <ul aria-label="On the last MOT" className="grid gap-3 sm:grid-cols-2">
          {listed.map((fault) => {
            const PartIcon = PART_ICON[fault.part];
            return (
              <li
                key={fault.id}
                className="bg-bg-tertiary flex flex-col items-start justify-between gap-2 rounded-md p-3.5"
              >
                <div className="text-text-primary grid grid-cols-[auto_minmax(0,1fr)] gap-2.5">
                  <PartIcon className="h-6 w-6 shrink-0" />
                  <p className="text-base leading-snug font-semibold break-words">
                    {fault.number}. {fault.text}
                    <span
                      className={`mt-1 block text-sm ${SEVERITY_TEXT_CLASS[severityTone(fault.severity)]}`}
                    >
                      {fault.label}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onAskFault(fault)}
                  aria-label={`What does this mean? ${fault.text}`}
                  className={CHIP_CLASS}
                >
                  <HelpIcon />
                  What does this mean?
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <OtherMotItems audit={audit} />
      <ul
        aria-label="Other checks"
        className="text-text-primary grid gap-x-6 gap-y-2.5 text-base leading-snug sm:grid-cols-2"
      >
        {good.map((text) => (
          <CheckLine key={text} Icon={CheckIcon} iconClass="text-accent-primary">
            {text}
          </CheckLine>
        ))}
        {ulez === "compliant" || ulez === "non_compliant" ? null : (
          <CheckLine Icon={NotKnownIcon}>
            {ulezReason && !reasons.some((reason) => reason.includes(ulezReason))
              ? `${ulezReason} `
              : ""}
            <a
              href={TFL_CHECKER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK_CLASS}
            >
              Check this car on TfL&apos;s website
              <LinkOutIcon />
            </a>
          </CheckLine>
        )}
        {recall === "not-said" || recall === "not-read" ? (
          <CheckLine Icon={NotKnownIcon}>{RECALL_LINES[recall]}</CheckLine>
        ) : null}
        <CheckLine Icon={NotKnownIcon}>{NOT_CHECKED_SENTENCE}</CheckLine>
      </ul>
      <div className="flex flex-wrap gap-2.5">
        <Link href={carPage} className={CHIP_CLASS}>
          <CarIcon />
          {faults.length > listed.length ? `See all ${faults.length} MOT items` : "Full car page"}
        </Link>
        <Link href={`${carPage}/card`} className={CHIP_CLASS}>
          <CardIcon />
          Report card
        </Link>
        <button type="button" disabled={busy} onClick={onCompare} className={MAIN_CHIP_CLASS}>
          <CompareIcon />
          Compare with another car
        </button>
        <button type="button" disabled={busy} onClick={onRecalls} className={CHIP_CLASS}>
          <ShieldAlertIcon />
          Safety recalls
        </button>
        <button type="button" disabled={busy} onClick={onQuote} className={CHIP_CLASS}>
          <WrenchIcon />
          Check a garage quote
        </button>
        <button type="button" disabled={busy} onClick={onRights} className={CHIP_CLASS}>
          <ScalesIcon />I bought it and it has a fault
        </button>
      </div>
    </article>
  );
}

/** One check. The icon tells a good result from one that we do not know. */
function CheckLine({
  Icon,
  iconClass = "text-text-secondary",
  children,
}: {
  Icon: typeof CheckIcon;
  iconClass?: string;
  children: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
      <Icon className={`h-5 w-5 ${iconClass}`} />
      <span>{children}</span>
    </li>
  );
}

/** Our own words about one MOT item, so no AI is needed. */
export function FaultAnswer({ fault }: { fault: Fault }) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <dl className="flex flex-col gap-3">
        {faultDetails(fault).map(([title, text]) => (
          <div key={title}>
            <dt className="text-text-primary text-base font-bold">{title}</dt>
            <dd className="text-text-primary text-base leading-relaxed">{text}</dd>
          </div>
        ))}
      </dl>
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
