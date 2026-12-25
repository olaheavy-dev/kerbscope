import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { AnswerDetails, TopicChoices } from "@/components/AnswerDetails";
import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { sourceNote } from "@/components/OtherChecks";
import { answerTitle, isTopicNeeded, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, buyerAnswer, NOT_CHECKED_SENTENCE } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { motValidUntil, resolveMileageStatus } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  faultDetails,
  latestFaults,
  MOT_RESULTS_GUIDE_URL,
} from "@/lib/vehicles/faults";
import { plainPlate } from "@/lib/vehicles/plate";
import { severityTone } from "@/lib/vehicles/severity";
import { resolveVehicleVisual, VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";

export const CARD_CLASS =
  "border-border-primary bg-bg-secondary flex min-w-0 flex-col gap-4 rounded-lg border p-4 sm:p-5";
export const CHIP_CLASS =
  "border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold disabled:cursor-default disabled:opacity-60";
const LINK_CLASS = "text-text-link inline-flex min-h-11 items-center underline underline-offset-4";

/** The car page lists the rest. */
const MOST_ITEMS = 4;

/** What a buyer needs first. The car page holds everything else. */
export function CarResult({
  audit,
  onAskFault,
}: {
  audit: VehicleAuditResponse;
  onAskFault: (fault: Fault) => void;
}) {
  const { vehicle } = audit;
  const { tone, headline, reasons } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const faults = latestFaults(audit.motHistory);
  // The serious ones first, so that none is hidden behind the link to the rest.
  const isSerious = ({ severity }: Fault) => severityTone(severity) === "danger";
  const worstFirst = [...faults].sort((a, b) => Number(isSerious(b)) - Number(isSerious(a)));
  const validUntil = motValidUntil(audit);
  const good = [
    resolveMileageStatus(audit) === "no_drop" ? "The mileage did not go down between tests." : null,
    validUntil ? `The MOT is valid until ${formatDate(validUntil)}.` : null,
  ].filter(Boolean);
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
          {worstFirst.slice(0, MOST_ITEMS).map((fault) => (
            <li
              key={fault.id}
              className="bg-bg-tertiary flex flex-col items-start justify-between gap-2 rounded-md p-3.5"
            >
              <p className="text-text-primary text-base leading-snug font-semibold break-words">
                {fault.number}. {fault.text}
                <span className="text-text-secondary mt-1 block text-sm">{fault.label}</span>
              </p>
              <button
                type="button"
                onClick={() => onAskFault(fault)}
                aria-label={`What does this mean? ${fault.text}`}
                className={CHIP_CLASS}
              >
                What does this mean?
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {good.length > 0 ? <p className="text-text-primary text-base">{good.join(" ")}</p> : null}
      <p className="text-text-secondary text-sm leading-relaxed">{NOT_CHECKED_SENTENCE}</p>
      <div className="flex flex-wrap gap-2.5">
        <Link href={carPage} className={CHIP_CLASS}>
          {faults.length > MOST_ITEMS ? `See all ${faults.length} MOT items` : "Full car page"}
        </Link>
        <Link href="/quote" className={CHIP_CLASS}>
          Check a garage quote
        </Link>
        <Link href="/rights" className={CHIP_CLASS}>
          I bought it and it has a fault
        </Link>
      </div>
    </article>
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
        </a>
      </p>
    </article>
  );
}

export type PageTopic = Exclude<HelpTopic, "History">;

const PAGES: Record<PageTopic, { text: string; links: { href: string; label: string }[] }> = {
  Quote: {
    text: "Type in the lines of the quote. We check the sums and the VAT, and compare each line with the car's last MOT.",
    links: [{ href: "/quote", label: "Check a garage quote" }],
  },
  Rights: {
    text: "Your rights depend on who sold the car, two dates and how you paid. Four questions show which time limit applies.",
    links: [{ href: "/rights", label: "Check my rights" }],
  },
  Letter: {
    text: "Who is it for? We fill it in from your answers, and you send it yourself.",
    links: [
      { href: "/rights", label: "The dealer or finance company" },
      { href: "/quote", label: "The garage" },
    ],
  },
};

/** Leads to the page that asks for the details this topic needs. */
export function PageAnswer({ topic }: { topic: PageTopic }) {
  const { text, links } = PAGES[topic];
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <p className="text-text-primary text-base leading-relaxed">{text}</p>
      <div className="flex flex-wrap gap-2.5">
        {links.map(({ href, label }) => (
          <Link key={href} href={href} className={CHIP_CLASS}>
            {label}
          </Link>
        ))}
      </div>
    </article>
  );
}

export function AssistantAnswer({
  question,
  result,
  busy,
  onChoose,
  onRetry,
}: {
  question: string;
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
      <h2 className="text-text-primary text-lg font-bold">{answerTitle(result)}</h2>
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
