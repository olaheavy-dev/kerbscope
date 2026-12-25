import type { ComponentType } from "react";
import {
  BrakeDiscIcon,
  CarBodyIcon,
  ChevronDownIcon,
  EngineIcon,
  ExhaustIcon,
  GlassIcon,
  LampIcon,
  MirrorIcon,
  SpringIcon,
  TyreIcon,
  WrenchIcon,
} from "@/components/Icons";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { MOT_NOT_CHECKED_SENTENCE, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { partSpotFor } from "@/lib/vehicles/defectZones";
import {
  failsBeforePass,
  isFault,
  isFixedDuringTest,
  listDates,
  MOT_RESULTS_GUIDE_URL,
  severityLabel,
  withoutRuleNumber,
  type Fault,
  type FaultPart,
} from "@/lib/vehicles/faults";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { motResultTone, severityTone, type SeverityTone } from "@/lib/vehicles/severity";

const PART_ICON: Record<FaultPart, ComponentType<{ className?: string }>> = {
  brakes: BrakeDiscIcon,
  tyres: TyreIcon,
  suspension: SpringIcon,
  lights: LampIcon,
  glass: GlassIcon,
  mirrors: MirrorIcon,
  engine: EngineIcon,
  exhaust: ExhaustIcon,
  body: CarBodyIcon,
  other: WrenchIcon,
};

const TEXT_CLASS: Record<SeverityTone, string> = {
  danger: "text-status-danger",
  warning: "text-status-warning",
  neutral: "text-text-secondary",
};

const OPEN_CLASS: Record<SeverityTone, string> = {
  danger: "border-status-danger",
  warning: "border-status-warning",
  neutral: "border-border-secondary",
};

export const CAR_ID = "the-car";
export const faultCardId = (faultId: string) => `fault-${faultId}`;

function emptyMessage(audit: VehicleAuditResponse): string {
  if (audit.provenance.motSource === "unconfigured") return "MOT history is not set up here.";
  if (!wasMotHistoryRead(audit)) return MOT_NOT_CHECKED_SENTENCE;
  const latest = audit.motHistory.at(-1);
  if (!latest) return "There are no MOT tests on record for this car.";
  const date = formatDate(latest.completedDate);
  const result = motResultTone(latest.result);
  if (result === "fail") {
    return `The latest MOT, on ${date}, was a fail, but the record does not say why.`;
  }
  const fails = failsBeforePass(audit.motHistory);
  if (fails) return `The ${fails.isSameDay ? "retest" : "pass"} on ${date} lists no faults.`;
  const sameDay = audit.motHistory.some(
    (test) => test.completedDate === latest.completedDate && test.defects.some(isFault),
  );
  if (sameDay) {
    return `The latest MOT, on ${date}, lists no items, but another test that day does. See the MOT history below.`;
  }
  return result === "pass"
    ? `The car passed on ${date}, with no faults and nothing to watch on the record.`
    : `The latest MOT record, on ${date}, lists no faults.`;
}

/** Some items, such as a seat belt, have no one place on the car. They are listed beside it. */
const hasPlace = ({ zone, text }: Fault) =>
  partSpotFor("hero", PICTURE_POINTS.Hatchback!, zone, text) !== null;

function FaultCard({
  fault,
  open,
  onCar,
  onToggle,
}: {
  fault: Fault;
  open: boolean;
  /** Whether it has a pin on the car. */
  onCar: boolean;
  onToggle: () => void;
}) {
  const tone = severityTone(fault.severity);
  const Icon = PART_ICON[fault.part];
  const bodyId = `${faultCardId(fault.id)}-more`;
  const details = [
    ["What it means", fault.meaning],
    ...(fault.where ? [["Where it is", fault.where]] : []),
    ...(fault.seenBefore.length > 0
      ? [
          [
            "Seen before",
            `Also recorded on ${new Intl.ListFormat("en-GB").format(fault.seenBefore.map(formatDate))}.`,
          ],
        ]
      : []),
    ...(fault.question ? [["Ask the seller", fault.question]] : []),
  ];

  return (
    <li
      id={faultCardId(fault.id)}
      className={`bg-bg-secondary scroll-mt-4 rounded-lg border-2 ${open ? OPEN_CLASS[tone] : "border-border-primary"}`}
    >
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
          className="hover:bg-surface-hover grid min-h-16 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md p-3 text-left sm:p-3.5"
        >
          <span
            className={`bg-bg-tertiary flex h-11 w-11 items-center justify-center rounded-md ${TEXT_CLASS[tone]}`}
          >
            <Icon className="h-6 w-6 shrink-0" />
          </span>
          <span>
            <span className="text-text-primary block text-base leading-snug font-bold">
              {fault.number}. {fault.text}
            </span>
            <span className={`mt-0.5 block text-sm font-semibold ${TEXT_CLASS[tone]}`}>
              {fault.label}
            </span>
          </span>
          <ChevronDownIcon
            className={`text-text-tertiary h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h3>
      <dl
        id={bodyId}
        hidden={!open}
        className="flex flex-col gap-3 px-3 pb-4 sm:pr-10 sm:pl-[4.375rem]"
      >
        {details.map(([term, text]) => (
          <div key={term}>
            <dt className="text-text-primary text-sm font-bold">{term}</dt>
            <dd className="text-text-secondary text-base leading-relaxed">{text}</dd>
          </div>
        ))}
        {/* On a narrow screen the car is above the cards, so it can be out of view. */}
        {onCar ? (
          <div className="min-[900px]:hidden">
            <dt className="sr-only">On the car</dt>
            <dd>
              <a
                href={`#${CAR_ID}`}
                className="border-border-primary bg-bg-tertiary text-text-primary hover:border-border-secondary inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold"
              >
                See it on the car
              </a>
            </dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}

function SmallList({
  title,
  intro,
  items,
}: {
  title: string;
  intro: string;
  /** Each item, and a line about it. */
  items: (readonly [string, string | null])[];
}) {
  return (
    <div className="border-border-primary mt-2 border-t pt-4">
      <h3 className="text-text-primary text-base font-bold">{title}</h3>
      <p className="text-text-secondary mt-0.5 text-sm leading-relaxed">{intro}</p>
      <ul className="mt-3 flex flex-col gap-3">
        {items.map(([text, more], index) => (
          <li key={index}>
            <span className="text-text-primary block text-base leading-snug">{text}</span>
            {more ? <span className="text-text-secondary mt-0.5 block text-sm">{more}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One card for each item on the latest MOT, numbered like its pin on the car. */
export function FaultCards({
  audit,
  faults,
  pinned,
  selectedId,
  onSelect,
}: {
  audit: VehicleAuditResponse;
  faults: readonly Fault[];
  /** How many of the items, from the first, have a number on or beside the car. */
  pinned: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const latest = audit.motHistory.at(-1);
  const which = hasUnreadNewerMot(audit) ? "the last MOT we could read" : "the last MOT";
  const fails = failsBeforePass(audit.motHistory);
  const notes = (latest?.defects ?? []).filter((item) => !isFault(item));
  const fixed = faults.filter(isFixedDuringTest).length;
  return (
    <section aria-labelledby="latest-mot" className="flex min-w-0 flex-col gap-3">
      <div>
        <h2 id="latest-mot" className="text-text-primary text-xl font-bold">
          {faults.length === 0
            ? which.replace(/^t/, "T")
            : `${faults.length} ${faults.length === 1 ? "thing" : "things"} on ${which}${fixed > 0 ? `, ${fixed} fixed during the test` : ""}`}
        </h2>
        {faults.length > 0 && latest ? (
          <p className="text-text-secondary mt-0.5 text-sm">
            Tested on {formatDate(latest.completedDate)}.
          </p>
        ) : null}
      </div>

      {faults.length === 0 ? (
        <p className="text-text-secondary text-base leading-relaxed">{emptyMessage(audit)}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2.5">
            {faults.map((fault) => (
              <FaultCard
                key={fault.id}
                fault={fault}
                open={fault.id === selectedId}
                onCar={fault.number <= pinned && hasPlace(fault)}
                onToggle={() => onSelect(fault.id === selectedId ? null : fault.id)}
              />
            ))}
          </ul>
          <p className="text-text-secondary text-sm leading-relaxed">
            {faults.length > pinned
              ? `Only the first ${pinned} have a number on or beside the car. `
              : ""}
            <a
              href={MOT_RESULTS_GUIDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
            >
              What MOT results mean, on GOV.UK
            </a>
          </p>
        </>
      )}

      {fails && fails.items.length > 0 ? (
        <SmallList
          title={`On the failed ${fails.tests === 1 ? "test" : "tests"} ${
            fails.isSameDay ? "earlier that day" : `on ${listDates(fails.dates)}`
          }`}
          intro="The later pass does not list these. The record does not say what was done, so ask to see the bill."
          items={fails.items.map(({ text, severity, completedDate }) => [
            withoutRuleNumber(text),
            fails.dates.length === 1
              ? severityLabel(severity)
              : `${severityLabel(severity)}, ${formatDate(completedDate)}`,
          ])}
        />
      ) : null}
      {notes.length > 0 ? (
        <SmallList
          title="Notes from the tester"
          intro="These are not faults."
          items={notes.map(({ text, note }) => [
            withoutRuleNumber(text),
            note === "PartNotSeen" ? "The tester could not see this part." : null,
          ])}
        />
      ) : null}
    </section>
  );
}
