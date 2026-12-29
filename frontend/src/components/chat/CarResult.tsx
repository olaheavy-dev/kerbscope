import Image from "next/image";
import type { ComponentType } from "react";

import { CarDetails } from "@/components/chat/CarDetails";
import { WhoCanHelp } from "@/components/chat/WhoCanHelp";
import {
  CARD_CLASS,
  CHIP_CLASS,
  LINK_CLASS,
  PANEL_CLASS,
  SEVERITY_TILE_CLASS,
} from "@/components/chat/ChatCards";
import { OtherMotItems, PART_ICON, SEVERITY_TEXT_CLASS } from "@/components/FaultCards";
import {
  CalendarCheckIcon,
  CardIcon,
  CarsIcon,
  CheckIcon,
  CompareIcon,
  GaugeIcon,
  HelpIcon,
  LeafIcon,
  LinkOutIcon,
  LogbookIcon,
  NotKnownIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  StopIcon,
} from "@/components/Icons";
import { NumberPlate } from "@/components/NumberPlate";
import { sourceNote } from "@/components/OtherChecks";
import { motGap } from "@/lib/help/motGap";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import {
  ANSWER_ICON_CLASS,
  buyerAnswer,
  hasUnreadNewerMot,
  NOT_CHECKED_SENTENCE,
} from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { TFL_CHECKER_URL, todayInUk } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { type Fault, latestFaults, listDates, worstFirst } from "@/lib/vehicles/faults";
import { type Glance, glances } from "@/components/chat/glance";
import { severityTone } from "@/lib/vehicles/severity";
import { resolveVehicleVisual, VEHICLE_CUTOUT_IMAGE_CLASS } from "@/lib/vehicles/vehicleAssets";
import { logbookQuestion, newLogbook } from "@/lib/vehicles/viewing";

/** The window lists the rest. */
const MOST_ITEMS = 4;

const HEADING_CLASS = "text-text-primary text-lg leading-snug font-bold";
const TILE_CLASS = "grid h-12 w-12 shrink-0 place-items-center rounded-md";

/** What a buyer needs first: the answer, what the last MOT found, and four facts. The window has the rest. */
export function CarResult({
  audit,
  busy,
  onAskFault,
  onCompare,
  onRecalls,
  onSimilar,
  onReportCard,
}: {
  audit: VehicleAuditResponse;
  busy: boolean;
  onAskFault: (fault: Fault) => void;
  onCompare: () => void;
  onRecalls: () => void;
  onSimilar: () => void;
  onReportCard: () => void;
}) {
  const { vehicle, verification } = audit;
  const { tone, headline, reasons, itemCount } = buyerAnswer(audit);
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  const visual = resolveVehicleVisual(vehicle.make, vehicle.model, vehicle.bodyArchetype);
  const faults = latestFaults(audit.motHistory);
  // Every serious item shows here, however many there are.
  const serious = faults.filter(({ severity }) => severityTone(severity) === "danger").length;
  const listed = worstFirst(faults).slice(0, Math.max(MOST_ITEMS, serious));
  const more = faults.length - listed.length;
  const logbook = newLogbook(vehicle);
  const facts = glances(audit);
  const gap = motGap(audit, todayInUk());
  const isUlezSure = facts.ulez.isSure;
  const { ulezReason } = verification;
  const shown = reasons.filter((reason) => reason !== itemCount);

  return (
    <article
      aria-label={`Result for ${vehicle.registrationNumber}`}
      className={`${CARD_CLASS} sm:gap-6`}
    >
      <div
        className={`flex flex-col gap-3 rounded-md p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5 ${PANEL_CLASS[tone]}`}
      >
        <figure className="mx-auto w-52 max-w-full shrink-0 sm:mx-0 sm:w-[min(16rem,36%)]">
          <Image
            src={visual.image}
            width={600}
            height={338}
            alt=""
            loading="eager"
            sizes="16rem"
            className={VEHICLE_CUTOUT_IMAGE_CLASS}
          />
          <figcaption className="text-text-secondary text-center text-xs">
            An illustration, not this car.
          </figcaption>
        </figure>
        <div className="flex min-w-0 flex-col gap-2.5">
          <p className="text-text-primary flex flex-wrap items-center gap-x-3 gap-y-2 text-base font-semibold">
            <NumberPlate plate={vehicle.registrationNumber} />
            {carName(vehicle)}
          </p>
          <h2 className="text-text-primary grid grid-cols-[auto_minmax(0,1fr)] gap-2.5 text-xl leading-tight font-bold tracking-tight text-balance sm:text-2xl">
            <span data-testid="verdict-icon" data-tone={tone}>
              <Icon className={`mt-0.5 h-6 w-6 ${ANSWER_ICON_CLASS[tone]}`} />
            </span>
            {headline}
          </h2>
          {shown.length > 0 ? (
            <ul
              aria-label="Why"
              className="text-text-primary flex flex-col gap-1.5 text-base leading-relaxed"
            >
              {shown.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-text-secondary text-sm">{sourceNote(audit)}</p>
        </div>
      </div>

      {logbook ? (
        <section
          aria-label="New logbook"
          className="border-border-primary flex flex-wrap gap-3.5 rounded-md border p-3.5"
        >
          <span className={`${TILE_CLASS} bg-status-warning/10 text-status-warning`}>
            <LogbookIcon className="h-6 w-6" />
          </span>
          <div className="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
            <h3 className="text-text-primary text-base leading-snug font-bold">
              A new logbook on {formatDate(logbook)}
            </h3>
            <p className="text-text-secondary text-base leading-snug">
              DVLA issues one for a new keeper, a new number plate, changed details or a lost
              logbook. Its record does not say which.
            </p>
            <p className="bg-bg-tertiary text-text-primary mt-1 self-start rounded-2xl rounded-tl-sm px-4 py-2.5 text-base leading-snug font-semibold">
              “{logbookQuestion(logbook)}”
            </p>
          </div>
        </section>
      ) : null}

      {faults.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h3 className={HEADING_CLASS}>
            On the last MOT{hasUnreadNewerMot(audit) ? " we could read" : ""},{" "}
            {formatDate(faults[0]!.completedDate)}
          </h3>
          <ul aria-label="On the last MOT" className="grid gap-3 sm:grid-cols-2">
            {listed.map((fault) => (
              <MotItem key={fault.id} fault={fault} busy={busy} onAsk={() => onAskFault(fault)} />
            ))}
          </ul>
          {more > 0 ? (
            <p className="text-text-secondary text-base">
              {more} more {more === 1 ? "item is" : "items are"} in the details.
            </p>
          ) : null}
        </section>
      ) : null}
      <OtherMotItems audit={audit} />

      <section className="flex flex-col gap-3">
        <h3 className={HEADING_CLASS}>At a glance</h3>
        <ul
          aria-label="At a glance"
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,40%)),1fr))] gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,20%)),1fr))]"
        >
          <Fact Icon={CalendarCheckIcon} fact={facts.mot} />
          <Fact Icon={GaugeIcon} fact={facts.mileage} />
          <Fact Icon={ShieldAlertIcon} fact={facts.recall} />
          <Fact Icon={LeafIcon} fact={facts.ulez} />
        </ul>
        {isUlezSure ? null : (
          <p className="text-text-secondary text-base leading-snug">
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
          </p>
        )}
        <p className="text-text-secondary grid grid-cols-[auto_minmax(0,1fr)] gap-2 text-base leading-snug">
          <NotKnownIcon className="h-5 w-5" />
          {NOT_CHECKED_SENTENCE}
        </p>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(max(4.2rem,40%),1fr))] gap-2.5 *:first:col-span-full *:first:justify-center min-[380px]:grid-cols-[repeat(auto-fit,minmax(4.2rem,1fr))] sm:flex sm:flex-wrap">
        <CarDetails audit={audit} count={more > 0 ? faults.length : undefined} />
        <button
          type="button"
          disabled={busy}
          onClick={onCompare}
          aria-label="Compare with another car"
          className={ACTION_CLASS}
        >
          <CompareIcon className={ACTION_ICON_CLASS} />
          Compare
        </button>
        <button type="button" disabled={busy} onClick={onRecalls} className={ACTION_CLASS}>
          <ShieldAlertIcon className={ACTION_ICON_CLASS} />
          <span>
            <span className="max-sm:sr-only">Safety recalls</span>
            <span aria-hidden="true" className="sm:hidden">
              Recalls
            </span>
          </span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onSimilar}
          aria-label="Similar cars"
          className={ACTION_CLASS}
        >
          <CarsIcon className={ACTION_ICON_CLASS} />
          <span>
            Similar<span className="max-sm:sr-only"> cars</span>
          </span>
        </button>
        <button type="button" disabled={busy} onClick={onReportCard} className={ACTION_CLASS}>
          <CardIcon className={ACTION_ICON_CLASS} />
          Report card
        </button>
      </div>

      {/* Open when there is no history to show, so the person still has a next step. */}
      <WhoCanHelp
        about="records"
        isClosed={gap === "none"}
        isTestMissing={gap === "missing-test"}
      />
    </article>
  );
}

/** A square with its icon on top on a phone, and a normal button on a wider screen. */
const ACTION_CLASS = `${CHIP_CLASS} max-sm:border-border-primary max-sm:min-h-17 max-sm:flex-col max-sm:justify-center max-sm:gap-1.5 max-sm:rounded-md max-sm:px-1 max-sm:text-center max-sm:leading-tight sm:px-3.5`;
const ACTION_ICON_CLASS = "h-5 w-5 sm:h-4 sm:w-4";

function MotItem({ fault, busy, onAsk }: { fault: Fault; busy: boolean; onAsk: () => void }) {
  const Icon = PART_ICON[fault.part];
  const tone = severityTone(fault.severity);
  return (
    <li className="border-border-primary flex min-w-0 flex-wrap gap-3.5 rounded-md border px-3.5 pt-3.5 pb-1">
      <span className={`${TILE_CLASS} ${SEVERITY_TILE_CLASS[tone]} ${SEVERITY_TEXT_CLASS[tone]}`}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="flex min-w-0 flex-1 basis-40 flex-col items-start">
        <p className="text-text-primary text-base leading-snug font-bold break-words">
          {fault.name}
        </p>
        <p className={`text-sm font-bold ${SEVERITY_TEXT_CLASS[tone]}`}>{fault.label}</p>
        {fault.seenBefore.length > 0 ? (
          <p className="text-text-secondary text-sm">
            Also on the MOT of {listDates(fault.seenBefore)}
          </p>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={onAsk}
          aria-label={`What does this mean? ${fault.name}`}
          className="text-text-link mt-auto inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold underline-offset-4 hover:underline disabled:cursor-default disabled:opacity-60"
        >
          <HelpIcon />
          What does this mean?
        </button>
      </div>
    </li>
  );
}

const MARK = {
  good: { Icon: CheckIcon, iconClass: "text-accent-primary", valueClass: "text-text-primary" },
  bad: { Icon: StopIcon, iconClass: "text-status-danger", valueClass: "text-status-danger" },
  unsure: {
    Icon: NotKnownIcon,
    iconClass: "text-text-secondary",
    valueClass: "text-text-primary",
  },
};

function Fact({ Icon, fact }: { Icon: ComponentType<{ className?: string }>; fact: Glance }) {
  const { Icon: Mark, iconClass, valueClass } = MARK[fact.mark];
  return (
    <li className="bg-bg-tertiary flex min-w-0 flex-col gap-1.5 rounded-md p-3.5">
      <span className="text-text-secondary flex justify-between">
        <Icon className="h-6 w-6" />
        <Mark className={`h-5 w-5 ${iconClass}`} />
      </span>
      <span className="text-text-secondary text-sm leading-snug">{fact.label}</span>
      <span className={`text-base leading-tight font-bold break-words ${valueClass}`}>
        {fact.value}
      </span>
    </li>
  );
}
