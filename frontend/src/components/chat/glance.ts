import { motCheck } from "@/components/OtherChecks";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { resolveMileageStatus, resolveUlezStatus, todayInUk } from "@/lib/vehicles/checks";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { formatDate } from "@/lib/vehicles/dates";
import { type CarRecall, carRecall } from "@/lib/vehicles/recalls";
import { motResultTone } from "@/lib/vehicles/severity";

export interface Glance {
  label: string;
  value: string;
  mark: "good" | "bad" | "unsure";
}

const ULEZ = {
  compliant: ["Meets the standard", "good"],
  non_compliant: ["You pay to drive there", "bad"],
  probably_compliant: ["Probably meets the standard", "unsure"],
  probably_non_compliant: ["You probably pay to drive there", "unsure"],
  unknown: ["Not known", "unsure"],
} as const;

const RECALL: Record<CarRecall, readonly [string, Glance["mark"]]> = {
  "to-fix": ["Yes, on DVSA's record", "bad"],
  none: ["None on DVSA's record", "good"],
  "not-said": ["DVSA does not say", "unsure"],
  "not-read": ["Not checked", "unsure"],
};

/** Four facts, each in a few words. A tick is only for what a record says. */
export function glances(audit: VehicleAuditResponse, today = todayInUk()) {
  const mot = motCheck(audit, today);
  const latest = audit.motHistory.at(-1);
  const read = audit.motHistory.findLast(({ odometerAvailable }) => odometerAvailable);
  const miles = read ? `${read.odometerMiles.toLocaleString("en-GB")} miles` : "Not known";
  const isFail = latest !== undefined && motResultTone(latest.result) === "fail";
  const isOlder = read !== latest || hasUnreadNewerMot(audit);
  const mileage = resolveMileageStatus(audit);
  const ulez = resolveUlezStatus(audit.verification);
  const fact = (label: string, [value, mark]: readonly [string, Glance["mark"]]): Glance => ({
    label,
    value,
    mark,
  });
  return {
    // A fail, or records that disagree, must never sit beside a plain "valid until".
    mot:
      mot.tone === "clear" && mot.until
        ? fact("MOT valid until", [formatDate(mot.until), "good"])
        : fact("MOT", [mot.title, mot.tone === "warning" || isFail ? "bad" : "unsure"]),
    mileage:
      mileage === "no_drop"
        ? fact("Mileage, no drop found", [miles, "good"])
        : mileage === "flagged"
          ? fact("Mileage, after a drop", [miles, "bad"])
          : fact(isOlder ? "Last mileage on record" : "Mileage at the last MOT", [
              mileage === "not_checked" ? "Not checked" : miles,
              "unsure",
            ]),
    recall: fact("Safety recall to fix", RECALL[carRecall(audit)]),
    ulez: {
      ...fact("London's ULEZ", ULEZ[ulez]),
      isSure: ulez === "compliant" || ulez === "non_compliant",
    },
  };
}
