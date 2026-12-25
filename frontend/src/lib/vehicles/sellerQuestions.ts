import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { isFixedDuringTest, latestFaults, sameDayRetest } from "@/lib/vehicles/faults";
import { severityTone } from "@/lib/vehicles/severity";

const list = (items: readonly { text: string }[]) =>
  items.map(({ text }) => text.replace(/\.$/, "")).join("; ");

/** What to ask before paying, most important first. Code writes every question. */
export function sellerQuestions(audit: {
  motHistory: readonly MotTestRecord[];
  verification: { clockingDetected: boolean };
}): string[] {
  const { motHistory, verification } = audit;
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
    if (others.length > 0) {
      questions.push(
        `The MOT on ${date} recorded: ${list(others)}. ${has(others)} been checked or put right?`,
      );
    }
    if (sameDayRetest(motHistory)) {
      questions.push(`What was done to the car between the failed MOT and the pass on ${date}?`);
    }
  }

  questions.push(
    "Is any finance still owed on the car?",
    "Can I see the logbook (V5C) and the bills for any work?",
  );
  return questions;
}
