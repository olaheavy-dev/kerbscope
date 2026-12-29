import type { ComponentType, ReactNode } from "react";

import { SEVERITY_TILE_CLASS } from "@/components/chat/cardClasses";
import {
  BrakeDiscIcon,
  CarBodyIcon,
  EngineIcon,
  ExhaustIcon,
  GlassIcon,
  LampIcon,
  MirrorIcon,
  SpringIcon,
  TyreIcon,
  WrenchIcon,
} from "@/components/Icons";
import type { MotDefect, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { MOT_NOT_CHECKED_SENTENCE, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { partSpotFor } from "@/lib/vehicles/defectZones";
import {
  failsBeforePass,
  type FailsBeforePass,
  isFault,
  listDates,
  namedItem,
  withoutRuleNumber,
  type Fault,
  type FaultPart,
} from "@/lib/vehicles/faults";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { motResultTone, severityTone, type SeverityTone } from "@/lib/vehicles/severity";

export const PART_ICON: Record<FaultPart, ComponentType<{ className?: string }>> = {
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

export const SEVERITY_TEXT_CLASS: Record<SeverityTone, string> = {
  danger: "text-status-danger",
  warning: "text-status-warning",
  neutral: "text-text-secondary",
};

export function emptyMessage(audit: VehicleAuditResponse): string {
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
export const hasPlace = ({ zone, text }: Fault) =>
  partSpotFor(PICTURE_POINTS.Hatchback!, zone, text) !== null;

/** One MOT item: its picture, its name and how serious it is. The colour comes from the severity. */
export function MotItemCard({
  item,
  children,
}: {
  item: Pick<Fault, "part" | "severity" | "name" | "label">;
  children?: ReactNode;
}) {
  const Icon = PART_ICON[item.part];
  const tone = severityTone(item.severity);
  return (
    <li className="border-border-primary flex min-w-0 flex-wrap gap-3.5 rounded-md border p-3.5">
      <span
        className={`grid h-12 w-12 shrink-0 place-items-center rounded-md ${SEVERITY_TILE_CLASS[tone]} ${SEVERITY_TEXT_CLASS[tone]}`}
      >
        <Icon className="h-6 w-6" />
      </span>
      <div className="flex min-w-0 flex-1 basis-40 flex-col items-start">
        <p className="text-text-primary text-base leading-snug font-bold break-words">
          {item.name}
        </p>
        <p className={`text-sm font-bold ${SEVERITY_TEXT_CLASS[tone]}`}>{item.label}</p>
        {children}
      </div>
    </li>
  );
}

function FailedItems({ fails }: { fails: FailsBeforePass<MotDefect> }) {
  return (
    <div className="border-border-primary mt-2 border-t pt-4">
      <h3 className="text-text-primary text-base font-bold">
        On the failed {fails.tests === 1 ? "test" : "tests"}{" "}
        {fails.isSameDay ? "earlier that day" : `on ${listDates(fails.dates)}`}
      </h3>
      <p className="text-text-secondary mt-0.5 text-sm leading-relaxed">
        The later pass does not list these. The record does not say what was done, so ask to see the
        bill.
      </p>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3">
        {fails.items.map((item, index) => {
          const named = namedItem(item);
          return (
            <MotItemCard key={index} item={named}>
              {named.name === named.text ? null : (
                <p className="text-text-secondary text-sm break-words">
                  The tester wrote: {named.text}
                </p>
              )}
              {fails.dates.length === 1 ? null : (
                <p className="text-text-secondary text-sm">
                  On the MOT of {formatDate(item.completedDate)}
                </p>
              )}
            </MotItemCard>
          );
        })}
      </ul>
    </div>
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

/** What a test before the latest pass found, and the tester's notes, which are not faults. */
export function OtherMotItems({ audit }: { audit: Pick<VehicleAuditResponse, "motHistory"> }) {
  const fails = failsBeforePass(audit.motHistory);
  const notes = (audit.motHistory.at(-1)?.defects ?? []).filter((item) => !isFault(item));
  return (
    <>
      {fails && fails.items.length > 0 ? <FailedItems fails={fails} /> : null}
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
    </>
  );
}
