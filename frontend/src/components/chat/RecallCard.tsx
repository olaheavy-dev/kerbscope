import { CARD_CLASS, MAIN_CHIP_CLASS, PANEL_CLASS } from "@/components/chat/ChatCards";
import { DetailsDialog } from "@/components/DetailsDialog";
import {
  CalendarCheckIcon,
  CarIcon,
  LinkOutIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SpeechIcon,
  StopIcon,
  WrenchIcon,
} from "@/components/Icons";
import { InfoButton } from "@/components/InfoButton";
import { sourceNote } from "@/components/OtherChecks";
import type { ModelRecall, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS } from "@/lib/vehicles/buyerAnswer";
import { carName, plainName } from "@/lib/vehicles/carName";
import { formatDate } from "@/lib/vehicles/dates";
import {
  aboutThisCar,
  carRecall,
  modelRecallsTitle,
  oneOf,
  RECALL_CHECK_URL,
  RECALL_HEADLINES,
} from "@/lib/vehicles/recalls";

const UNDER_HEADING_CLASS = "text-text-secondary mt-0.5 pl-7 text-base";
const HEADING_CLASS =
  "text-text-primary grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-lg leading-snug font-bold";
const NOTE_CLASS = "text-text-secondary grid grid-cols-[auto_minmax(0,1fr)] gap-1.5";
/** The card gives its room to the fault, because the danger often stands at the end of DVSA's words. */
const SHORT_FIX = 90;

/** Safety recalls: first this car, then cars like it, then what to ask the seller. */
export function RecallCard({
  audit,
  number,
  isChosen = false,
}: {
  audit: VehicleAuditResponse;
  number: number;
  /** The assistant or a topic button chose this card, so the words may have meant another car. */
  isChosen?: boolean;
}) {
  const { vehicle, modelRecalls } = audit;
  const state = carRecall(audit);
  const items = modelRecalls?.items ?? [];
  const title = modelRecallsTitle(modelRecalls);
  const Icon = state === "none" ? ShieldCheckIcon : ShieldAlertIcon;
  const tone = state === "to-fix" ? "warning" : state === "none" ? "clear" : "neutral";
  const isToFix = state === "to-fix";
  // The words of a recall that says "do not drive" stay on the card. The large window has every recall.
  const dangers = items.filter((item) => item.saysDoNotDrive);

  const details =
    items.length > 0 ? (
      <DetailsDialog title={title} count={items.length} isQuiet>
        <div data-explained className="flex flex-wrap items-center gap-1">
          <p className="text-text-secondary max-w-[calc(100%-3rem)] text-base leading-relaxed">
            {isToFix ? "The recall on this car may be one of these. " : ""}
            Each one covers only some cars, and one may be missing.
          </p>
          <HowWeMatch />
        </div>
        <ul aria-label="All recalls" className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <Recall key={item.number} item={item} isWhole />
          ))}
        </ul>
        <SourceLine readOn={modelRecalls?.readOn} isWhole />
      </DetailsDialog>
    ) : null;

  return (
    <article
      aria-label={`Recalls for ${vehicle.registrationNumber}${number > 1 ? ` ${number}` : ""}`}
      className={`${CARD_CLASS} sm:gap-6`}
    >
      {isChosen ? (
        <p className={`${NOTE_CLASS} text-sm`}>
          <CarIcon className="mt-0.5 h-4 w-4" />
          <span>{aboutThisCar(vehicle)}</span>
        </p>
      ) : null}
      <div
        className={`@container flex flex-col gap-4 rounded-md p-[min(1rem,5vw)] sm:p-6 ${PANEL_CLASS[tone]}`}
      >
        {/* The words go under the icon when their longest one does not fit beside it (#572). */}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-1.5">
          <span className="bg-bg-secondary grid h-12 w-12 shrink-0 place-items-center rounded-full">
            <Icon className={`h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
          </span>
          <div
            className={`flex min-w-0 grow basis-[min-content] flex-col gap-1.5 ${isToFix ? "" : "pb-1.5"}`}
          >
            <p className="text-text-secondary text-sm">
              {carName(vehicle)}, {vehicle.registrationNumber}. {sourceNote(audit)}
            </p>
            <h2 className="text-text-primary text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
              {RECALL_HEADLINES[state]}
            </h2>
            {isToFix ? (
              <p className="text-text-primary mt-1 text-base">
                DVSA&apos;s record for this number plate says so.
              </p>
            ) : null}
          </div>
        </div>
        {isToFix && dangers.length > 0 ? (
          <p className="text-status-danger grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-base leading-snug font-bold">
            <StopIcon className="mt-0.5 h-5 w-5" />
            For some cars like this one, DVSA&apos;s record says: do not drive. Find out which
            recall it is before you drive this car.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 sm:pl-16">
          <a
            href={RECALL_CHECK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${MAIN_CHIP_CLASS} @max-[12rem]:rounded-2xl @max-[12rem]:py-2`}
          >
            {isToFix ? "See which recall, on GOV.UK" : "Check this car on GOV.UK"}
            <LinkOutIcon />
          </a>
          {isToFix ? (
            details
          ) : (
            <p className="text-text-secondary text-sm">Free, with the number plate.</p>
          )}
        </div>
      </div>
      {isToFix ? null : (
        <section aria-label="Cars like this one" className="flex flex-col gap-3">
          <div data-explained className="flex flex-wrap items-start gap-2">
            <div className="min-w-0 flex-1">
              <h3 className={HEADING_CLASS}>
                <CarIcon className="mt-0.5 h-5 w-5" />
                {title}
              </h3>
              {items.length > 0 ? (
                <p className={UNDER_HEADING_CLASS}>
                  {state === "none"
                    ? "Each one covers only some cars, and may have been fixed already. One may be missing."
                    : "Each one covers only some cars, and one may be missing."}
                </p>
              ) : modelRecalls?.status === "Ready" ? (
                <p className={UNDER_HEADING_CLASS}>
                  There may still be one, because DVSA can write the name or the dates in another
                  way.
                </p>
              ) : null}
            </div>
            {/* Its circle stands around the icon, so the icon lines up with the heading and the edge. */}
            {items.length > 0 ? <HowWeMatch className="-mt-2.5 -mr-2.5" /> : null}
          </div>
          {dangers.length > 0 ? (
            <ul aria-label="Recalls" className="grid gap-3 sm:has-[>:nth-child(2)]:grid-cols-2">
              {dangers.map((item) => (
                <Recall key={item.number} item={item} />
              ))}
            </ul>
          ) : null}
          {details ? <div>{details}</div> : null}
        </section>
      )}
      <section>
        <h3 className={HEADING_CLASS}>
          <SpeechIcon className="mt-0.5 h-5 w-5" />
          {isToFix ? "Before you buy" : "Ask the seller"}
        </h3>
        <p
          className={
            isToFix
              ? "text-text-primary mt-1 pl-7 text-base leading-relaxed"
              : "bg-bg-tertiary text-text-primary mt-2.5 rounded-2xl rounded-tl-sm px-4 py-3 text-base leading-relaxed font-semibold sm:ml-7 sm:w-fit"
          }
        >
          {isToFix
            ? `Ask the seller to have it fixed first, at ${oneOf(vehicle.make)} dealer.`
            : "“Has every safety recall on this car been fixed, and can you show me proof from the dealer?”"}
        </p>
        <p className="text-text-secondary mt-2 pl-7 text-base">
          You do not usually have to pay for a recall repair.
        </p>
      </section>
      {/* Also with no recall in the list: an old list can miss a new one, and only its day tells (#698). */}
      {isToFix ? null : <SourceLine readOn={modelRecalls?.readOn} />}
    </article>
  );
}

function Recall({ item, isWhole = false }: { item: ModelRecall; isWhole?: boolean }) {
  const count = item.vehicleCount;
  return (
    <li className="border-border-primary flex min-w-0 flex-col gap-2.5 rounded-md border p-4 break-words">
      {item.saysDoNotDrive ? (
        <p className="text-status-danger bg-status-danger/10 flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-sm font-bold">
          <StopIcon />
          DVSA&apos;s record says: do not drive
        </p>
      ) : null}
      <p className="text-text-primary text-base leading-snug font-semibold">{item.defect}</p>
      {item.remedy && (isWhole || item.remedy.length <= SHORT_FIX) ? (
        <p className={`${NOTE_CLASS} text-base leading-snug`}>
          <WrenchIcon className="mt-0.5 h-4 w-4" />
          <span>
            <span className="font-bold">The fix:</span> {item.remedy}
          </span>
        </p>
      ) : null}
      <p className="text-text-secondary mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-sm">
        <span className="inline-flex items-center gap-1.5">
          <CalendarCheckIcon />
          Recalled {formatDate(item.launchedOn)}
        </span>
        {count ? (
          <span className="inline-flex items-center gap-1.5">
            <CarIcon />
            {count.toLocaleString("en-GB")} {count === 1 ? "vehicle" : "vehicles"}
          </span>
        ) : null}
      </p>
      {isWhole ? (
        <p className="text-text-secondary text-sm">
          {item.listedFor.length > 0
            ? `DVSA lists it for: ${item.listedFor.map(plainName).join(", ")}. `
            : ""}
          Number {item.number}.
        </p>
      ) : null}
      {item.hasBuildDates ? null : (
        <p className="text-text-secondary text-sm">
          DVSA gives no build dates, so it may be for other years.
        </p>
      )}
    </li>
  );
}

/** The text opens upwards, so that it does not cover "do not drive" in the list under it. */
const HowWeMatch = ({ className }: { className?: string }) => (
  <InfoButton about="How we match recalls" opensUp className={className}>
    We match the car&apos;s model and build dates with DVSA&apos;s recall file, so some recalls may
    not fit this car.
  </InfoButton>
);

function SourceLine({ readOn, isWhole = false }: { readOn?: string | null; isWhole?: boolean }) {
  if (!readOn) return null;
  return (
    <p className="text-text-secondary max-w-[68ch] text-sm leading-relaxed">
      {isWhole
        ? `The faults and fixes are in DVSA's own words, from its recall file as we read it on ${formatDate(readOn)}, under the Open Government Licence v3.0.`
        : `From DVSA's recall file, read on ${formatDate(readOn)}, under the Open Government Licence v3.0.`}
    </p>
  );
}
