import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import {
  currentPass,
  motProblem,
  motValidUntil,
  saysNotValid,
  todayInUk,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { isFixedDuringTest, latestFaults, type Fault } from "@/lib/vehicles/faults";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

const openFaults = (audit: VehicleAuditResponse) =>
  latestFaults(audit.motHistory).filter((fault) => !isFixedDuringTest(fault));

export interface PricePoint {
  id: string;
  text: string;
  recorded: string;
}

/** What is fair to raise about the price: only faults on the latest MOT, each with its dates. */
export function pricePoints(audit: VehicleAuditResponse): PricePoint[] {
  const open = openFaults(audit);
  const isSerious = ({ severity }: Fault) => severityTone(severity) === "danger";
  return [...open.filter(isSerious), ...open.filter((fault) => !isSerious(fault))].map(
    ({ id, text, completedDate, seenBefore }) => ({
      id,
      text,
      recorded: `Recorded at the MOT on ${formatDate(completedDate)}${
        seenBefore.length > 0 ? `, and on ${seenBefore.map(formatDate).join(" and ")}` : ""
      }.`,
    }),
  );
}

function nextMotDue(audit: VehicleAuditResponse, today: string): string {
  const problem = motProblem(audit, today);
  if (problem) return `${problem} The car needs a new one.`;

  const pass = currentPass(audit, today);
  if (pass?.expiryDate && saysNotValid(audit.vehicle.motStatus)) {
    return `DVSA has a pass that lasts until ${formatDate(pass.expiryDate)}, but DVLA says the MOT is not valid.`;
  }
  const until = motValidUntil(audit, today);
  if (!until) return "The records do not say when the next MOT is due.";
  const latest = audit.motHistory.at(-1);
  return latest && motResultTone(latest.result) === "fail"
    ? `The latest MOT was a fail. DVLA says the older one lasts until ${formatDate(until)}.`
    : `The next MOT is due by ${formatDate(until)}.`;
}

export interface NextMot {
  due: string;
  /** Minor faults and advisories on the latest test, and any fault that an earlier test also had. */
  faults: Fault[];
  /** DVLA knows about a test that we could not read, so the list may be out of date. */
  hasNewerTest: boolean;
}

export function beforeNextMot(audit: VehicleAuditResponse, today = todayInUk()): NextMot {
  return {
    due: nextMotDue(audit, today),
    faults: openFaults(audit).filter(
      ({ severity, seenBefore }) =>
        ["MINOR", "ADVISORY"].includes(severity.toUpperCase()) || seenBefore.length > 0,
    ),
    hasNewerTest: hasUnreadNewerMot(audit),
  };
}
