import type { ReactNode } from "react";
import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import type { AuditProvenance, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";
import {
  currentPass,
  MILEAGE_LABELS,
  MOT_NOT_CHECKED_SENTENCE,
  motProblem,
  motValidUntil,
  resolveMileageStatus,
  resolveUlezStatus,
  saysNotValid,
  TFL_CHECKER_URL,
  todayInUk,
  wasMotHistoryRead,
  type UlezDisplayStatus,
} from "@/lib/vehicles/checks";
import { formatDate, formatWhen } from "@/lib/vehicles/dates";
import { type FirstMot, firstMot, firstMotWords } from "@/lib/vehicles/firstMot";
import { motResultTone } from "@/lib/vehicles/severity";

/** Where the records came from. Only the live services count as this car's real records. */
export function sourceNote(audit: SourcedAudit, now?: Date): string {
  const { vehicleSource, motSource, fetchedAtUtc } = audit.provenance;
  if (vehicleSource === "mock" || motSource === "mock") return "Sample data, not a real car.";
  if (vehicleSource !== "live-production") {
    return "Some records are test data or were not available.";
  }
  const when = fetchedAtUtc ? formatWhen(fetchedAtUtc, now) : null;
  const fetched = when ? `, fetched ${when}` : "";
  return motSource === "live" && wasMotHistoryRead(audit)
    ? `From live DVLA and DVSA records${fetched}.`
    : `From live DVLA records${fetched}. ${MOT_NOT_CHECKED_SENTENCE}`;
}

type SourcedAudit = Pick<VehicleAuditResponse, "motHistory" | "motHistoryRead" | "verification"> & {
  provenance: AuditProvenance;
};

/** One line about the MOT that never disagrees with the main answer. */
export function motCheck(
  audit: VehicleAuditResponse,
  today: string,
): { tone: AnswerTone; title: string; until?: string | null; lead?: string; first?: FirstMot } {
  const { motStatus, motExpiryDate } = audit.vehicle;
  const problem = motProblem(audit, today);
  if (problem) return { tone: "warning", title: problem.replace(/\.$/, "") };

  const pass = currentPass(audit, today);
  if (pass && saysNotValid(motStatus)) {
    return { tone: "attention", title: "DVLA and DVSA disagree about the MOT" };
  }
  if (motStatus.toLowerCase() !== "valid") {
    // Too new for an MOT. A date that has passed, or may have, says nothing good, so the status stays not known.
    const first = firstMot(audit, today);
    if (first && !first.isPast) return { tone: "neutral", title: "First MOT due", first };
    return pass
      ? { tone: "clear", title: "MOT is valid", until: pass.expiryDate }
      : { tone: "neutral", title: "MOT status not known" };
  }
  const until = motValidUntil(audit, today);
  // DVLA still says "Valid", but its own date has passed and no test that we read explains it.
  if (!until && motExpiryDate) return { tone: "neutral", title: "MOT status not known" };
  const latest = audit.motHistory.at(-1);
  return latest && motResultTone(latest.result) === "fail"
    ? {
        tone: "attention",
        title: "The latest MOT was a fail",
        until,
        lead: "DVLA still says that an MOT is valid",
      }
    : { tone: "clear", title: "MOT is valid", until };
}

/**
 * "The tax is not transferred to you when you buy the vehicle."
 * https://www.gov.uk/sold-bought-vehicle
 */
const TAX_STAYS_SENTENCE =
  "The tax does not come with the car, so you must tax it before you drive it.";

export function taxCheck(
  { taxStatus, taxDueDate }: VehicleAuditResponse["vehicle"],
  today: string,
): { tone: AnswerTone; title: string; text?: string | null; note?: string } {
  const status = taxStatus.toLowerCase();
  if (status === "sorn") return { tone: "attention", title: "Off the road (SORN)" };
  if (status === "untaxed" || status.startsWith("not taxed")) {
    return { tone: "attention", title: "Not taxed" };
  }
  if (status !== "taxed") return { tone: "neutral", title: "Tax status not known" };
  const isPast = Boolean(taxDueDate && taxDueDate < today);
  return {
    tone: isPast ? "attention" : "clear",
    title: "Taxed",
    text: taxDueDate ? `Tax ${isPast ? "was" : "is"} due on ${formatDate(taxDueDate)}.` : null,
    note: TAX_STAYS_SENTENCE,
  };
}

const ULEZ_TITLE: Record<UlezDisplayStatus, string> = {
  compliant: "Meets the ULEZ standard",
  non_compliant: "Does not meet the ULEZ standard",
  probably_compliant: "ULEZ: an estimate",
  probably_non_compliant: "ULEZ: an estimate",
  unknown: "ULEZ not known",
};

/** An estimate never looks like a checked result. */
const ULEZ_TONE: Record<UlezDisplayStatus, AnswerTone> = {
  compliant: "clear",
  non_compliant: "warning",
  probably_compliant: "neutral",
  probably_non_compliant: "neutral",
  unknown: "neutral",
};

function Check({
  tone,
  title,
  children,
}: {
  tone: AnswerTone;
  title: string;
  children?: ReactNode;
}) {
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  return (
    <li
      data-tone={tone}
      className="bg-bg-secondary grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-2.5 p-4"
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${ANSWER_ICON_CLASS[tone]}`} />
      <div>
        <p className="text-text-primary text-base font-semibold">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** Mileage, MOT, tax and ULEZ, in one block that sits right under the car. */
export function OtherChecks({
  audit,
  today = todayInUk(),
}: {
  audit: VehicleAuditResponse;
  today?: string;
}) {
  const { vehicle, verification } = audit;
  const mileage = resolveMileageStatus(audit);
  const mot = motCheck(audit, today);
  const tax = taxCheck(vehicle, today);
  const ulez = resolveUlezStatus(verification);
  const text = "text-text-secondary text-sm leading-relaxed";

  return (
    <section
      aria-labelledby="other-checks"
      className="border-border-primary bg-bg-secondary overflow-hidden rounded-lg border"
    >
      <h2 id="other-checks" className="sr-only">
        The other checks
      </h2>
      {/* The gaps show the colour behind them, so the lines are right with one column or two. */}
      <ul className="bg-border-primary grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(9.5rem,40%)),1fr))] gap-px">
        <Check
          tone={mileage === "no_drop" ? "clear" : mileage === "flagged" ? "warning" : "neutral"}
          title={MILEAGE_LABELS[mileage]}
        />
        <Check tone={mot.tone} title={mot.title}>
          {mot.until ? (
            <p className={text}>
              {mot.lead ? `${mot.lead}, until` : "Until"} {formatDate(mot.until)}.
            </p>
          ) : null}
          {mot.first ? (
            <p className={text}>
              {firstMotWords(mot.first).replace(/^./, (letter) => letter.toUpperCase())}.
            </p>
          ) : null}
        </Check>
        <Check tone={tax.tone} title={tax.title}>
          {tax.text ? <p className={text}>{tax.text}</p> : null}
          {tax.note ? <p className={text}>{tax.note}</p> : null}
        </Check>
        <Check tone={ULEZ_TONE[ulez]} title={ULEZ_TITLE[ulez]}>
          <p className={text}>{verification.ulezReason}</p>
          {ulez === "compliant" || ulez === "non_compliant" ? null : (
            <a
              href={TFL_CHECKER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-text-link inline-flex min-h-11 items-center text-sm underline underline-offset-2"
            >
              Check this car on TfL&apos;s website
            </a>
          )}
        </Check>
      </ul>
    </section>
  );
}
