import { useId, useMemo, useState } from "react";

import { NotChecked } from "@/components/BuyerAnswer";
import { CarRecords } from "@/components/CarRecords";
import { CaseFileShowroomStage } from "@/components/CaseFileShowroomStage";
import { CarHeadline } from "@/components/chat/CarHeadline";
import {
  CHIP_CLASS,
  LINK_CLASS,
  PANEL_CLASS,
  SEVERITY_TILE_CLASS,
} from "@/components/chat/ChatCards";
import { CopySummary } from "@/components/chat/CopySummary";
import { ViewingChecklist } from "@/components/chat/ViewingChecklist";
import { DetailsDialog } from "@/components/DetailsDialog";
import {
  emptyMessage,
  hasPlace,
  OtherMotItems,
  SEVERITY_TEXT_CLASS,
} from "@/components/FaultCards";
import {
  CarIcon,
  ChecklistIcon,
  GaugeIcon,
  LinkOutIcon,
  ShieldCheckIcon,
  SpeechIcon,
  WrenchIcon,
} from "@/components/Icons";
import { MileageOverTime } from "@/components/MileageOverTime";
import { NextMot } from "@/components/NextMot";
import { OtherChecks, sourceNote } from "@/components/OtherChecks";
import { PartIcon } from "@/components/PartIcon";
import { PricePoints } from "@/components/PricePoints";
import { SellerQuestions } from "@/components/SellerQuestions";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { buyerAnswer, hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { carName } from "@/lib/vehicles/carName";
import { carPartOf } from "@/lib/vehicles/carParts";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  cardDetails,
  latestFaults,
  listDates,
  MOT_RESULTS_GUIDE_URL,
  watchSentence,
  worstFirst,
} from "@/lib/vehicles/faults";
import { carRecall, RECALL_CHECK_URL, RECALL_LINES } from "@/lib/vehicles/recalls";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";
import { severityTone } from "@/lib/vehicles/severity";

/** More pins than this cover each other on a phone. The list still shows every item. */
const MAX_PINS = 6;

type Part = "mot" | "mileage" | "ask" | "viewing" | "checks";

/** Everything we know about the car, in the large window over the chat. */
export function CarDetails({
  audit,
  count,
  initialFaultId,
  label = initialFaultId ? "See it on the car" : undefined,
  isQuiet,
  showsAnswer = false,
}: {
  audit: VehicleAuditResponse;
  count?: number;
  initialFaultId?: string;
  /** For a button that is not "View details". */
  label?: string;
  isQuiet?: boolean;
  /** For a person who has not seen the answer: the window starts with it. The car's own card shows it. */
  showsAnswer?: boolean;
}) {
  const { vehicle } = audit;
  return (
    <DetailsDialog
      title={
        <>
          {carName(vehicle)},{" "}
          <span className="whitespace-nowrap">{vehicle.registrationNumber}</span>
        </>
      }
      count={count}
      label={label}
      Icon={label ? CarIcon : undefined}
      isQuiet={isQuiet}
    >
      {showsAnswer ? <Answer audit={audit} /> : null}
      <Details audit={audit} initialFaultId={initialFaultId} />
    </DetailsDialog>
  );
}

function Answer({ audit }: { audit: VehicleAuditResponse }) {
  const { tone, headline } = buyerAnswer(audit);
  return (
    <div className={`rounded-md p-4 sm:p-6 ${PANEL_CLASS[tone]}`}>
      <CarHeadline tone={tone} headline={headline} />
    </div>
  );
}

function Details({
  audit,
  initialFaultId,
}: {
  audit: VehicleAuditResponse;
  initialFaultId?: string;
}) {
  const id = useId();
  const [selectedId, setSelectedId] = useState<string | null>(initialFaultId ?? null);
  // The chat lists the worst items first. Use that order on the picture and in 3D too.
  const faults = useMemo(
    () =>
      worstFirst(latestFaults(audit.motHistory)).map((fault, index) => ({
        ...fault,
        number: index + 1,
      })),
    [audit],
  );
  const initial = faults.find((fault) => fault.id === initialFaultId);
  const pinned = useMemo(() => {
    const pins = faults.slice(0, MAX_PINS);
    // Keep the answer in view even when the list has more serious items than pins.
    if (initial && initial.number > MAX_PINS) pins[MAX_PINS - 1] = initial;
    return pins;
  }, [faults, initial]);

  const links = [
    { part: "mot", Icon: WrenchIcon, label: `MOT (${faults.length})` },
    { part: "mileage", Icon: GaugeIcon, label: "Mileage" },
    { part: "ask", Icon: SpeechIcon, label: `Questions (${sellerQuestions(audit).length})` },
    { part: "viewing", Icon: ChecklistIcon, label: "Checklist" },
    { part: "checks", Icon: ShieldCheckIcon, label: "Checks" },
  ] as const;

  // Not links with a "#": that would be a step in the history, and the window closes on such a step.
  const goTo = (name: string) => {
    const element = document.getElementById(`${id}-${name}`);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView?.({ block: "start" });
  };
  const place = (part: Part) => ({
    id: `${id}-${part}`,
    tabIndex: -1,
    className: "scroll-mt-4 rounded-lg",
  });

  return (
    <>
      <nav aria-label="Parts of this window">
        {/* On a phone the buttons fill two even rows. */}
        <ul className="flex flex-wrap gap-2 max-sm:gap-1.5">
          {links.map(({ part, Icon, label }) => (
            <li key={part} className="max-sm:grow">
              <button
                type="button"
                onClick={() => goTo(part)}
                className={`${CHIP_CLASS} max-sm:w-full max-sm:justify-center max-sm:gap-1.5 max-sm:px-2.5`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid grid-cols-1 items-start gap-6 min-[900px]:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="min-w-0 min-[900px]:[@media(min-height:640px)]:sticky min-[900px]:[@media(min-height:640px)]:top-4">
          <CaseFileShowroomStage
            id={`${id}-car`}
            audit={audit}
            faults={pinned}
            initial3d={!!initial}
            onSelectIn3d={setSelectedId}
            selectedDefectId={selectedId}
            onSelectDefect={(faultId) => {
              setSelectedId(faultId);
              goTo(faultId);
            }}
          />
        </div>
        <div {...place("mot")}>
          <section aria-labelledby="window-mot" className="flex flex-col gap-3">
            <div>
              <h2 id="window-mot" className="text-text-primary text-xl font-bold text-balance">
                On the last MOT{hasUnreadNewerMot(audit) ? " we could read" : ""}
              </h2>
              {faults[0] ? (
                <p className="text-text-secondary mt-0.5 text-base">
                  Tested on {formatDate(faults[0].completedDate)}. {watchSentence(faults)}
                </p>
              ) : (
                <p className="text-text-secondary mt-0.5 text-base">{emptyMessage(audit)}</p>
              )}
            </div>
            {faults.length > 0 ? (
              <ul aria-label="MOT items in full" className="flex flex-col gap-3">
                {faults.map((fault) => (
                  <WholeItem
                    key={fault.id}
                    fault={fault}
                    isSelected={fault.id === selectedId}
                    id={`${id}-${fault.id}`}
                    onShow={
                      pinned.includes(fault) && hasPlace(fault)
                        ? () => {
                            setSelectedId(fault.id);
                            goTo("car");
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            ) : null}
            {faults.length > 0 ? (
              <p className="text-text-secondary text-base leading-relaxed">
                {initial && initial.number > MAX_PINS
                  ? `Items 1 to ${MAX_PINS - 1} and ${initial.number} have a number on or beside the car. `
                  : faults.length > MAX_PINS
                    ? `Only the first ${MAX_PINS} have a number on or beside the car. `
                    : ""}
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
            ) : null}
            <OtherMotItems audit={audit} />
          </section>
        </div>
      </div>

      <div {...place("mileage")}>
        <MileageOverTime audit={audit} />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 min-[900px]:grid-cols-2">
        <div {...place("ask")}>
          <SellerQuestions audit={audit} />
        </div>
        <div {...place("viewing")}>
          <ViewingChecklist audit={audit} />
        </div>
      </div>
      <div {...place("checks")}>
        <div className="flex flex-col gap-6">
          <OtherChecks audit={audit} />
          <section
            aria-labelledby="window-recall"
            className="border-border-primary bg-bg-secondary rounded-lg border p-4 sm:p-6"
          >
            <h2 id="window-recall" className="text-text-primary text-xl font-bold text-balance">
              Safety recalls
            </h2>
            <p className="text-text-secondary mt-1 max-w-[68ch] text-base leading-relaxed">
              {RECALL_LINES[carRecall(audit)]}{" "}
              <a
                href={RECALL_CHECK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK_CLASS}
              >
                Check this car on GOV.UK
                <LinkOutIcon />
              </a>
            </p>
          </section>
          <div className="grid grid-cols-1 items-start gap-6 min-[900px]:grid-cols-2">
            <PricePoints audit={audit} />
            <div className={faults.length > 0 ? "flex flex-col gap-6" : "contents"}>
              <NextMot audit={audit} />
              <NotChecked />
            </div>
          </div>
          <CarRecords audit={audit} />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-secondary max-w-[68ch] text-sm leading-relaxed">
          {sourceNote(audit)}
        </p>
        <CopySummary audit={audit} />
      </div>
    </>
  );
}

function WholeItem({
  fault,
  isSelected,
  id,
  onShow,
}: {
  fault: Fault;
  isSelected: boolean;
  id: string;
  /** Missing when the item has no number on the car. */
  onShow?: () => void;
}) {
  const tone = severityTone(fault.severity);
  const details = cardDetails(fault);
  return (
    <li
      id={id}
      tabIndex={-1}
      className={`bg-bg-secondary flex scroll-mt-4 flex-col gap-3 rounded-lg border p-4 ${isSelected ? "border-accent-primary" : "border-border-primary"}`}
    >
      <div className="flex gap-4">
        <span
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-md ${SEVERITY_TILE_CLASS[tone]} ${SEVERITY_TEXT_CLASS[tone]}`}
        >
          <PartIcon part={carPartOf(fault)} className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h3 className="text-text-primary text-base leading-snug font-bold break-words">
            {fault.number}. {fault.name}
          </h3>
          <p className="text-text-secondary mt-0.5 text-sm">
            <span className={`font-bold ${SEVERITY_TEXT_CLASS[tone]}`}>{fault.label}</span>
            {fault.seenBefore.length > 0
              ? `. Also recorded on ${listDates(fault.seenBefore)}.`
              : null}
          </p>
        </div>
      </div>
      {details.length > 0 ? (
        <dl className="flex flex-col gap-2.5">
          {details.map(([title, text]) => (
            <div key={title}>
              <dt className="text-text-primary text-sm font-bold">{title}</dt>
              <dd className="text-text-secondary text-base leading-relaxed break-words">{text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {onShow ? (
        <button
          type="button"
          onClick={onShow}
          aria-label={`See it on the car: ${fault.name}`}
          // From this width the car is beside the list, so there is nothing to go to.
          className={`${CHIP_CLASS} self-start min-[900px]:hidden`}
        >
          <CarIcon className="h-4 w-4" />
          See it on the car
        </button>
      ) : null}
    </li>
  );
}
