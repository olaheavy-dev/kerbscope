import type { ReactNode } from "react";
import { ShieldAlertIcon, ShieldCheckIcon } from "@/components/Icons";
import type { AuditProvenance, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS, type AnswerTone } from "@/lib/vehicles/buyerAnswer";
import {
  MILEAGE_LABELS,
  motProblem,
  resolveMileageStatus,
  resolveUlezStatus,
  TFL_CHECKER_URL,
  todayInUk,
  type UlezDisplayStatus,
} from "@/lib/vehicles/checks";
import { formatDate, formatWhen } from "@/lib/vehicles/dates";
import { sentenceCase } from "@/lib/vehicles/carName";

/** Where the records came from. Only the live services count as this car's real records. */
export function sourceNote(
  { vehicleSource, motSource, fetchedAtUtc }: AuditProvenance,
  now?: Date,
): string {
  if (vehicleSource === "mock" || motSource === "mock") return "Sample data, not a real car.";
  if (vehicleSource === "live-production" && motSource === "live") {
    const when = fetchedAtUtc ? formatWhen(fetchedAtUtc, now) : null;
    return `From live DVLA and DVSA records${when ? `, fetched ${when}` : ""}.`;
  }
  return "Some records are test data or were not available.";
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
    <li data-tone={tone} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 py-3">
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${ANSWER_ICON_CLASS[tone]}`} />
      <div>
        <p className="text-text-primary text-base font-semibold">{title}</p>
        {children}
      </div>
    </li>
  );
}

/** Mileage, MOT, tax and ULEZ, one line each. */
export function OtherChecks({ audit }: { audit: VehicleAuditResponse }) {
  const { vehicle, verification } = audit;
  const today = todayInUk();
  const mileage = resolveMileageStatus(audit);
  const mot = motProblem(audit, today);
  const motIsValid = !mot && vehicle.motStatus.toLowerCase() === "valid";
  const taxed = vehicle.taxStatus.toLowerCase() === "taxed";
  const taxIsDue = Boolean(vehicle.taxDueDate && vehicle.taxDueDate < today);
  const ulez = resolveUlezStatus(verification);
  const text = "text-text-secondary text-sm leading-relaxed";

  return (
    <section aria-labelledby="other-checks">
      <h2 id="other-checks" className="text-text-primary text-xl font-bold">
        The other checks
      </h2>
      <ul className="divide-border-primary mt-1 divide-y">
        <Check
          tone={mileage === "no_drop" ? "clear" : mileage === "flagged" ? "warning" : "neutral"}
          title={MILEAGE_LABELS[mileage]}
        />
        <Check
          tone={motIsValid ? "clear" : mot ? "warning" : "neutral"}
          title={mot ? mot.replace(/\.$/, "") : `MOT status: ${vehicle.motStatus.toLowerCase()}`}
        >
          {motIsValid && vehicle.motExpiryDate ? (
            <p className={text}>Until {formatDate(vehicle.motExpiryDate)}.</p>
          ) : null}
        </Check>
        <Check
          tone={taxed && !taxIsDue ? "clear" : "attention"}
          title={
            /^sorn$/i.test(vehicle.taxStatus)
              ? "Off the road (SORN)"
              : sentenceCase(vehicle.taxStatus)
          }
        >
          {taxed && vehicle.taxDueDate ? (
            <p className={text}>
              Tax {taxIsDue ? "was" : "is"} due on {formatDate(vehicle.taxDueDate)}.
            </p>
          ) : null}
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
