import Link from "next/link";
import { useId } from "react";

import { placeOf } from "@/components/car3d/place";
import { CAR_ID } from "@/components/FaultCards";
import { sourceNote } from "@/components/OtherChecks";
import { type MotLine, compareWithMot, lastMotFaults } from "@/lib/quote/motLines";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { carName } from "@/lib/vehicles/carName";
import { wasMotHistoryRead } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  failsBeforePass,
  isFault,
  isFixedDuringTest,
  withoutRuleNumber,
} from "@/lib/vehicles/faults";
import { motResultTone } from "@/lib/vehicles/severity";

export type MotComparison =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "done"; audit: VehicleAuditResponse; texts: string[] };

const KINDS: Record<MotLine["kind"], { label: string; tone: string; note?: string }> = {
  matched: {
    label: "Looks like this MOT item",
    tone: "text-text-primary",
    note: "The words match. Ask the garage if it is the same part.",
  },
  partly: {
    label: "Partly looks like this MOT item",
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

function RecordedFaults({ faults }: { faults: readonly Fault[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {faults.map((fault) => {
        const where = whereOf(fault);
        return (
          <li key={fault.id} className="border-border-secondary border-l-2 pl-3">
            <p className="text-text-primary text-base leading-snug break-words">{fault.text}</p>
            <p className="text-text-secondary mt-1 text-sm">
              {fault.label}, {formatDate(fault.completedDate)}.{where ? ` ${where}` : ""}
              {isFixedDuringTest(fault) ? " It was put right at the test station." : ""}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function Compared({ audit, texts }: { audit: VehicleAuditResponse; texts: string[] }) {
  const latest = audit.motHistory.at(-1);
  if (!latest) {
    return (
      <p className="text-text-secondary text-base leading-relaxed">
        {wasMotHistoryRead(audit)
          ? "There are no MOT tests on record for this car, so there is nothing to compare."
          : "The MOT history could not be checked, so we could not compare your lines."}
      </p>
    );
  }

  const recorded = lastMotFaults(audit.motHistory);
  const { lines, notLinked } = compareWithMot(texts, recorded);
  const tone = motResultTone(latest.result);
  const result = tone === "pass" ? "a pass" : tone === "fail" ? "a fail" : "result not recorded";
  // Such as a child seat that hid a belt: not a fault, but the part was not seen.
  const notes = latest.defects.filter((item) => !isFault(item));
  const fails = failsBeforePass(audit.motHistory);
  return (
    <>
      <p className="text-text-secondary text-base leading-relaxed">
        The last MOT was on {formatDate(latest.completedDate)} ({result}).{" "}
        {fails
          ? `${fails.sentence} We compared ${fails.tests === 1 ? "both" : "all of these"} tests.`
          : ""}
      </p>
      <ol className="flex flex-col">
        {lines.map(({ text, kind, faults, maybe }, index) => {
          const { label, tone: colour, note } = recorded.length > 0 ? KINDS[kind] : NOTHING;
          return (
            <li key={index} className="border-border-primary flex flex-col gap-2 border-t py-4">
              <h3 className="text-text-primary text-base font-bold break-words">
                {text || `Line ${index + 1}, with no description`}
              </h3>
              <p className={`text-sm font-semibold ${colour}`}>{label}</p>
              {note ? <p className="text-text-secondary text-sm leading-relaxed">{note}</p> : null}
              {faults.length > 0 ? <RecordedFaults faults={faults} /> : null}
              {maybe.length > 0 && faults.length > 0 ? (
                <p className="text-text-secondary text-sm">It may also be about this:</p>
              ) : null}
              {maybe.length > 0 ? <RecordedFaults faults={maybe} /> : null}
            </li>
          );
        })}
      </ol>
      {notLinked.length > 0 ? (
        <div className="border-border-primary flex flex-col gap-3 border-t pt-4">
          <h3 className="text-text-primary text-base font-bold">
            {fails && !fails.isSameDay ? "Also on these MOTs" : "Also on the last MOT"}. We did not
            link these to a line
          </h3>
          <RecordedFaults faults={notLinked} />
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

/** Which lines of the quote are about something on the last MOT. */
export function QuoteMotLines({ comparison }: { comparison: MotComparison }) {
  const id = useId();
  const audit = comparison.status === "done" ? comparison.audit : null;
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-border-secondary bg-bg-secondary flex flex-col gap-4 rounded-lg border p-5 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="text-text-primary text-xl font-bold">
          Your quote and the last MOT
        </h2>
        {audit ? (
          <p className="text-text-secondary mt-1 text-sm">
            {carName(audit.vehicle)}. {sourceNote(audit)}
          </p>
        ) : null}
      </div>
      <p
        role="status"
        className={comparison.status === "loading" ? "text-text-secondary" : "sr-only"}
      >
        {comparison.status === "loading"
          ? "Reading the last MOT..."
          : comparison.status === "done"
            ? "Compared with the last MOT."
            : ""}
      </p>
      {comparison.status === "failed" ? (
        <p role="alert" className="text-status-danger text-base">
          {comparison.message}
        </p>
      ) : null}
      {comparison.status === "done" ? (
        <>
          <Compared audit={comparison.audit} texts={comparison.texts} />
          <Link
            href={`/cases/${comparison.audit.vehicle.registrationNumber.replace(/\s/g, "")}#${CAR_ID}`}
            // The address holds the plate, so it is asked for only on a press.
            prefetch={false}
            className="text-text-link inline-flex min-h-11 items-center self-start text-base underline underline-offset-4"
          >
            See the MOT items on the car
          </Link>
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
