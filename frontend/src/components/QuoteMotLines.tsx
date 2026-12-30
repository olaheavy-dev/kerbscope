import { type ReactNode, useId } from "react";

import { placeOf } from "@/components/car3d/place";
import { CarDetails } from "@/components/chat/CarDetails";
import { LimitLine } from "@/components/ErrorBox";
import { ErrorReference } from "@/components/ErrorReference";
import { RecordIcon, ShieldAlertIcon, WrenchIcon } from "@/components/Icons";
import { type MotLine, compareWithMot, lastMotFaults } from "@/lib/quote/motLines";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  failsBeforePass,
  isFault,
  isFixedDuringTest,
  withoutRuleNumber,
} from "@/lib/vehicles/faults";
import { limitOf } from "@/lib/vehicles/limits";
import { motResultTone } from "@/lib/vehicles/severity";

export type MotComparison =
  | { status: "loading" }
  | { status: "failed"; message: string; reference?: string }
  | { status: "done"; audit: VehicleAuditResponse; texts: string[] };

const KINDS: Record<
  MotLine["kind"],
  { label: string; summary?: string; tone: string; note?: string }
> = {
  matched: {
    label: "Looks like this MOT item",
    summary: "Looks like an MOT item",
    tone: "text-text-primary",
    note: "The words match. Ask the garage if it is the same part.",
  },
  partly: {
    label: "Partly looks like this MOT item",
    summary: "Partly looks like an MOT item",
    tone: "text-text-primary",
    note: "Some of this line matches what is below. We cannot say that the rest does, so ask the garage.",
  },
  unclear: {
    label: "Not clear",
    tone: "text-status-warning",
    note: "This may be about what is below. Ask the garage which part it is, and where on the car.",
  },
  none: {
    label: "No match found",
    tone: "text-text-primary",
    note: "We did not find this among the MOT items, but testers can use other words. This does not mean that the work is not needed.",
  },
  unread: {
    label: "Not compared",
    tone: "text-text-primary",
    note: "We cannot tell exactly which part this is, so we cannot say if the MOT recorded it.",
  },
};

/** The last MOT recorded no fault at all, so this is true whatever the line says. */
const NOTHING = {
  label: "Nothing recorded",
  tone: "text-text-primary",
  note: "The last MOT recorded no faults. That does not mean that the work is not needed.",
};

function whereOf({ where, zone, text }: Fault): string | null {
  if (where) return where;
  const { side, end } = placeOf(zone, text);
  const spot = end === "front" ? "At the front" : end === "rear" ? "At the rear" : null;
  if (side === "both") return spot ? `${spot}, on both sides.` : "On both sides.";
  return spot ? `${spot}. The record does not give the side.` : null;
}

/** `onlyDate` is the day of the one test that was compared. It stands above the lines, so not on each item. */
function RecordedFaults({
  faults,
  onlyDate,
  isQuiet = false,
}: {
  faults: readonly Fault[];
  onlyDate: string | null;
  isQuiet?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {faults.map((fault) => {
        const where = whereOf(fault);
        return (
          <li key={fault.id} className="border-border-secondary border-l-2 pl-3">
            <p
              className={`${isQuiet ? "text-text-secondary" : "text-text-primary"} text-base leading-snug break-words`}
            >
              {fault.text}
            </p>
            <p className="text-text-secondary mt-1 text-sm">
              {fault.label}
              {fault.completedDate === onlyDate ? "" : `, ${formatDate(fault.completedDate)}`}.
              {where ? ` ${where}` : ""}
              {isFixedDuringTest(fault) ? " It was put right at the test station." : ""}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/** What the last MOT says about each line, or null when there is no test to compare with. */
export function compareQuote({ audit, texts }: { audit: VehicleAuditResponse; texts: string[] }) {
  const latest = audit.motHistory.at(-1);
  if (!latest) return null;
  const recorded = lastMotFaults(audit.motHistory);
  const fails = failsBeforePass(audit.motHistory);
  return {
    latest,
    hasRecorded: recorded.length > 0,
    ...compareWithMot(texts, recorded),
    // Such as a child seat that hid a belt: not a fault, but the part was not seen.
    notes: latest.defects.filter((item) => !isFault(item)),
    fails,
    /** Null when the items come from tests on more than one day. Then each item says its own. */
    onlyDate: fails && !fails.isSameDay ? null : latest.completedDate,
  };
}
type Comparison = NonNullable<ReturnType<typeof compareQuote>>;

// No green tick: a match of words does not say that the work or its price is right.
const LOOK: Record<MotLine["kind"], { Icon: typeof ShieldAlertIcon; icon: string }> = {
  matched: { Icon: RecordIcon, icon: "text-text-link" },
  partly: { Icon: RecordIcon, icon: "text-text-link" },
  unclear: { Icon: ShieldAlertIcon, icon: "text-status-warning" },
  none: { Icon: WrenchIcon, icon: "text-text-secondary" },
  unread: { Icon: WrenchIcon, icon: "text-text-secondary" },
};

const FROM_BEFORE = "From before your change";

/**
 * Words about what was in the form before. The mark takes their place, and they stay unseen and unread under
 * it, so that nothing below moves.
 */
function Marked({
  isOld,
  markClass,
  className,
  children,
}: {
  isOld: boolean;
  markClass?: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className="grid">
      <p className={`${className} col-start-1 row-start-1 ${isOld ? "invisible" : ""}`}>
        {children}
      </p>
      {isOld ? <p className={`${markClass} col-start-1 row-start-1`}>{FROM_BEFORE}</p> : null}
    </div>
  );
}

/** Above the lines of the quote, once: which test they are compared with. */
export function ComparedWith({
  comparison: { latest, fails },
  isOld,
}: {
  comparison: Comparison;
  /** The number plate changed, so this is about another car. */
  isOld: boolean;
}) {
  const tone = motResultTone(latest.result);
  const result = tone === "pass" ? "a pass" : tone === "fail" ? "a fail" : "result not recorded";
  return (
    <Marked
      isOld={isOld}
      className="text-text-secondary text-base leading-relaxed"
      markClass="text-text-secondary text-base leading-relaxed font-bold"
    >
      The last MOT was on {formatDate(latest.completedDate)} ({result}).
      {fails
        ? ` ${fails.sentence} We compared ${fails.tests === 1 ? "both" : "all of these"} tests.`
        : ""}
    </Marked>
  );
}

/** Under a line of the quote: what the last MOT recorded about it. */
export function LineMatch({
  line,
  comparison: { hasRecorded, onlyDate },
  isOld,
}: {
  line: MotLine;
  comparison: Comparison;
  /** The words of this line or the number plate changed, so this is about something else. */
  isOld: boolean;
}) {
  const { kind, faults, maybe } = line;
  const { label, tone, note } = hasRecorded ? KINDS[kind] : NOTHING;
  const { Icon, icon } = LOOK[hasRecorded ? kind : "none"];
  return (
    <div
      data-testid="line-match"
      className="bg-bg-primary mt-3 flex flex-col gap-3 rounded-md px-[min(1rem,4vw)] py-3"
    >
      {/* With very large text, the words go under the icon. */}
      <div className="flex flex-wrap items-start gap-x-2.5 gap-y-1">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${isOld ? "text-text-secondary" : icon}`} />
        <div className="min-w-0 flex-[1_1_11rem]">
          <Marked
            isOld={isOld}
            className={`text-base font-bold ${tone}`}
            markClass="text-text-secondary text-base font-bold"
          >
            {label}
          </Marked>
          {note ? (
            <p className="text-text-secondary mt-0.5 text-sm leading-relaxed">{note}</p>
          ) : null}
        </div>
      </div>
      {faults.length > 0 ? (
        <RecordedFaults faults={faults} onlyDate={onlyDate} isQuiet={isOld} />
      ) : null}
      {maybe.length > 0 && faults.length > 0 ? (
        <p className="text-text-secondary text-sm">It may also be about this:</p>
      ) : null}
      {maybe.length > 0 ? (
        <RecordedFaults faults={maybe} onlyDate={onlyDate} isQuiet={isOld} />
      ) : null}
    </div>
  );
}

function Compared({
  comparison: { hasRecorded, lines, notLinked, notes, fails, onlyDate },
  onSeeLines,
}: {
  comparison: Comparison;
  onSeeLines: () => void;
}) {
  const counts = (Object.keys(KINDS) as MotLine["kind"][])
    .map((kind) => ({ kind, count: lines.filter((line) => line.kind === kind).length }))
    .filter(({ count }) => count > 0);
  return (
    <>
      {hasRecorded ? (
        <ul className="border-border-primary divide-border-primary divide-y border-y">
          {counts.map(({ kind, count }) => (
            <li
              key={kind}
              className="text-text-primary flex justify-between gap-4 py-2.5 text-base"
            >
              <span>{KINDS[kind].summary ?? KINDS[kind].label}</span>
              <span className="font-semibold">
                {count} {count === 1 ? "line" : "lines"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-text-primary text-base leading-relaxed">{NOTHING.note}</p>
      )}
      <button
        type="button"
        onClick={onSeeLines}
        className="text-text-link min-h-11 cursor-pointer self-start text-base underline underline-offset-4"
      >
        See the result for each line
      </button>
      {notLinked.length > 0 ? (
        <div className="flex flex-col gap-3">
          <h3 className="text-text-primary text-base font-bold">
            Other items on {fails && !fails.isSameDay ? "these MOTs" : "the last MOT"}
          </h3>
          <RecordedFaults faults={notLinked} onlyDate={onlyDate} />
        </div>
      ) : null}
      {notes.length > 0 ? (
        <div className="border-border-primary flex flex-col gap-2 border-t pt-4">
          <h3 className="text-text-primary text-base font-bold">The tester also wrote</h3>
          <ul className="text-text-secondary flex flex-col gap-2 text-sm break-words">
            {notes.map(({ text }, index) => (
              <li key={index}>{withoutRuleNumber(text)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-text-secondary text-sm leading-relaxed">
        We compare the words only. An MOT shows the car on the day of the test, so a garage can find
        something new.
      </p>
    </>
  );
}

/** The last MOT beside our calculation: how many lines it is about, and what no line is about. */
export function QuoteMotLines({
  state,
  comparison,
  onSeeLines,
}: {
  state: MotComparison;
  /** Null while there is nothing to compare. */
  comparison: Comparison | null;
  onSeeLines: () => void;
}) {
  const id = useId();
  const limit = state.status === "failed" ? limitOf(state.message) : null;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-primary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="text-text-primary text-xl font-bold">
          Your quote and the last MOT
        </h2>
      </div>
      <p role="status" className={state.status === "loading" ? "text-text-secondary" : "sr-only"}>
        {state.status === "loading"
          ? "Checking the last MOT..."
          : state.status === "done"
            ? "Compared with the last MOT."
            : ""}
      </p>
      {state.status === "failed" ? (
        <>
          {limit ? (
            <LimitLine limit={limit} />
          ) : (
            <p role="alert" className="text-status-danger text-base">
              {state.message}
            </p>
          )}
          {state.reference ? <ErrorReference value={state.reference} /> : null}
        </>
      ) : null}
      {state.status === "done" ? (
        <>
          {comparison ? (
            <Compared comparison={comparison} onSeeLines={onSeeLines} />
          ) : (
            <p className="text-text-secondary text-base leading-relaxed">
              {wasMotHistoryRead(state.audit)
                ? "There are no MOT tests on record for this car, so there is nothing to compare."
                : "The MOT history could not be checked, so we could not compare your lines."}
            </p>
          )}
          <div className="self-start">
            <CarDetails
              audit={state.audit}
              label="See the MOT items on the car"
              isQuiet
              showsAnswer
            />
          </div>
          <p className="text-text-tertiary text-sm">
            Contains public sector information from DVLA and DVSA licensed under the{" "}
            <a
              href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
              className="text-text-link underline underline-offset-4"
            >
              Open Government Licence v3.0
            </a>
            .
          </p>
        </>
      ) : null}
    </section>
  );
}
