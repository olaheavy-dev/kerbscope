import { CARD_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/ChatCards";
import { DetailsDialog } from "@/components/DetailsDialog";
import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import { sourceNote } from "@/components/OtherChecks";
import type { ModelRecall, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS } from "@/lib/vehicles/buyerAnswer";
import { carName, plainName } from "@/lib/vehicles/carName";
import { formatDate } from "@/lib/vehicles/dates";
import {
  carRecall,
  modelRecallsTitle,
  RECALL_CHECK_URL,
  RECALL_HEADLINES,
  shortened,
} from "@/lib/vehicles/recalls";

/** The large window has the rest. */
const MOST_RECALLS = 2;
/** The card gives its room to the fault, because the danger often stands at the end of DVSA's words. */
const SHORT_FIX = 90;

/** Safety recalls: first this car, then cars like it, then what to ask the seller. */
export function RecallCard({ audit, number }: { audit: VehicleAuditResponse; number: number }) {
  const { vehicle, modelRecalls } = audit;
  const state = carRecall(audit);
  const items = modelRecalls?.items ?? [];
  const title = modelRecallsTitle(modelRecalls);
  const Icon = state === "none" ? ShieldCheckIcon : ShieldAlertIcon;
  const tone = state === "to-fix" ? "warning" : state === "none" ? "clear" : "neutral";
  const isToFix = state === "to-fix";

  const details =
    items.length > 0 ? (
      <DetailsDialog
        title={title}
        label={items.length === 1 ? "View details" : `View details: all ${items.length}`}
        isQuiet
      >
        <p className="text-text-secondary text-base leading-relaxed">
          {isToFix ? "The recall on this car may be one of these. " : ""}
          Each one covers only some cars.
        </p>
        <ul aria-label="All recalls" className="grid gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <Recall key={item.number} item={item} isWhole />
          ))}
        </ul>
        <SourceLine readOn={modelRecalls?.readOn} />
      </DetailsDialog>
    ) : null;

  return (
    <article
      aria-label={`Recalls for ${vehicle.registrationNumber}${number > 1 ? ` ${number}` : ""}`}
      className={CARD_CLASS}
    >
      <div>
        <p className="text-text-secondary text-sm">
          {carName(vehicle)}, {vehicle.registrationNumber}. {sourceNote(audit)}
        </p>
        <h2 className="text-text-primary mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
          <Icon className={`mt-0.5 h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
          {RECALL_HEADLINES[state]}
        </h2>
        <p className="text-text-secondary mt-1.5 pl-8.5 text-base">
          {isToFix
            ? "DVSA's record for this number plate says so."
            : "Check it on GOV.UK with the number plate. It is free."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2.5">
        <a
          href={RECALL_CHECK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={MAIN_CHIP_CLASS}
        >
          {isToFix ? "See which recall, on GOV.UK" : "Check this car on GOV.UK"}
        </a>
        {isToFix ? details : null}
      </div>
      {isToFix ? null : (
        <section aria-label="Cars like this one" className="flex flex-col gap-3">
          <div>
            <h3 className="text-text-primary text-lg leading-snug font-bold">{title}</h3>
            {items.length > 0 ? (
              <p className="text-text-secondary text-base">
                Each one covers only some cars
                {state === "none" ? ", and may have been fixed already" : ""}.
              </p>
            ) : null}
          </div>
          {items.length > 0 ? (
            <ul aria-label="Recalls" className="grid gap-3 sm:grid-cols-2">
              {items.slice(0, MOST_RECALLS).map((item) => (
                <Recall key={item.number} item={item} />
              ))}
            </ul>
          ) : null}
          {details ? <div>{details}</div> : null}
        </section>
      )}
      <section className="border-border-primary border-t pt-4">
        <h3 className="text-text-primary text-lg font-bold">
          {isToFix ? "Before you buy" : "Ask the seller"}
        </h3>
        <p className="text-text-primary mt-1 text-base leading-relaxed">
          {isToFix
            ? "Ask the seller to have it fixed first, at a dealer for this make."
            : "“Has every safety recall on this car been fixed, and can you show me the paper from the dealer?”"}
        </p>
        <p className="text-text-secondary mt-1 text-base">
          You do not usually have to pay for a recall repair.
        </p>
      </section>
      {isToFix ? null : <SourceLine readOn={modelRecalls?.readOn} />}
    </article>
  );
}

function Recall({ item, isWhole = false }: { item: ModelRecall; isWhole?: boolean }) {
  const count = item.vehicleCount;
  return (
    <li className="bg-bg-tertiary flex min-w-0 flex-col gap-1.5 rounded-md p-3.5 break-words">
      {item.saysDoNotDrive ? (
        <p className="text-status-danger text-sm font-bold">
          DVSA&apos;s record says: do not drive
        </p>
      ) : null}
      <p className="text-text-primary text-base leading-snug font-semibold">
        {isWhole ? item.defect : shortened(item.defect)}
      </p>
      {item.remedy && (isWhole || item.remedy.length <= SHORT_FIX) ? (
        <p className="text-text-secondary text-base leading-snug">
          <span className="font-bold">The fix:</span> {item.remedy}
        </p>
      ) : null}
      <p className="text-text-secondary text-sm">
        Recalled on {formatDate(item.launchedOn)}.
        {count ? ` ${count.toLocaleString("en-GB")} ${count === 1 ? "vehicle" : "vehicles"}.` : ""}
      </p>
      {isWhole ? (
        <p className="text-text-secondary text-sm">
          DVSA lists it for: {item.listedFor.map(plainName).join(", ")}. Number {item.number}.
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

function SourceLine({ readOn }: { readOn?: string | null }) {
  if (!readOn) return null;
  return (
    <p className="text-text-secondary text-sm leading-relaxed">
      The faults and fixes are in DVSA&apos;s own words, from its recall file as we read it on{" "}
      {formatDate(readOn)}, under the Open Government Licence v3.0. We match the model and the build
      dates, so some may not fit this car, and one may be missing.
    </p>
  );
}
