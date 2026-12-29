import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import {
  currentPass,
  motProblem,
  saysNotValid,
  todayInUk,
  wasMotHistoryRead,
} from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import {
  type Fault,
  failsBeforePass,
  isFixedDuringTest,
  latestFaults,
  listDates,
} from "@/lib/vehicles/faults";
import { logbookQuestion, newLogbook } from "@/lib/vehicles/viewing";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

/** The short name of each item. An item with no short name keeps the tester's words, capital and all. */
const list = (items: readonly Pick<Fault, "name" | "text">[]) =>
  items
    .map(({ name, text }) =>
      name === text ? text.replace(/\.$/, "") : name.charAt(0).toLowerCase() + name.slice(1),
    )
    .join("; ");

/** What to ask before paying, most important first. Code writes every question. */
export function sellerQuestions(audit: VehicleAuditResponse, today = todayInUk()): string[] {
  const { vehicle, motHistory, verification } = audit;
  const questions: string[] = [];
  if (verification.clockingDetected) {
    questions.push("Why did the mileage go down between two MOT tests?");
  }

  const latest = motHistory.at(-1);
  if (latest) {
    const date = formatDate(latest.completedDate);
    const open = latestFaults(motHistory).filter((fault) => !isFixedDuringTest(fault));
    const serious = open.filter(({ severity }) => severityTone(severity) === "danger");
    const others = open.filter((fault) => !serious.includes(fault));
    const has = (faults: readonly unknown[]) => (faults.length === 1 ? "Has this" : "Have these");
    if (serious.length > 0) {
      questions.push(
        `The MOT on ${date} recorded: ${list(serious)}. ${has(serious)} been put right, and has the car passed an MOT since?`,
      );
    }
    const result = motResultTone(latest.result);
    if (result === "fail" && serious.length === 0) {
      questions.push(`Why did it fail its MOT on ${date}, and has it passed one since?`);
    } else if (result === "unknown") {
      questions.push(`What was the result of the MOT on ${date}?`);
    }
    if (others.length > 0) {
      questions.push(
        `The MOT on ${date} recorded: ${list(others)}. ${has(others)} been checked or put right?`,
      );
    }
    const fails = failsBeforePass(motHistory);
    if (fails) {
      const failed = `the failed ${fails.tests === 1 ? "MOT" : "MOTs"}${fails.isSameDay ? "" : ` on ${listDates(fails.dates)}`}`;
      questions.push(
        `What was done to the car between ${failed} and the pass on ${date}? Can I see the bill for it?`,
      );
    }
  }

  if (audit.recall === "Outstanding") {
    questions.push("Will you have the safety recall fixed before I buy it?");
  }
  if (!wasMotHistoryRead(audit)) {
    questions.push("Can I see the MOT certificates?");
  } else if (
    hasUnreadNewerMot(audit) ||
    (currentPass(audit, today) && saysNotValid(vehicle.motStatus))
  ) {
    questions.push("Can I see the newest MOT certificate?");
  }
  if (motProblem(audit, today)) {
    questions.push("Will you get a new MOT before I buy it?");
  }
  const logbook = newLogbook(vehicle, today);
  if (logbook) questions.push(logbookQuestion(logbook));
  if (vehicle.markedForExport) questions.push("Why is the car marked for export?");
  if (vehicle.taxStatus.toLowerCase() === "sorn") {
    questions.push("Why is the car declared off the road (SORN)?");
  }

  questions.push(
    "Is any finance still owed on the car?",
    "Can I see the logbook (V5C) and the bills for any work?",
  );
  return questions;
}
