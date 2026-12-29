import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { type Fault, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";

import { formatMoney } from "./money";
import { type MotLine, compareWithMot, lastMotFaults } from "./motLines";

/** Something that the driver can ask the garage about. */
export interface AskAbout {
  id: string;
  /** What the driver sees beside the box to tick. */
  label: string;
  /** The question in the message. */
  question: string;
  /** Ticked from the start when the check found something to ask. */
  isSuggested: boolean;
}

const list = new Intl.ListFormat("en-GB");
const quoted = (faults: readonly Fault[]) =>
  list.format(faults.map(({ text }) => `“${text.trim().replace(/\.$/, "")}”`));

function questionFor(line: MotLine | undefined, history: readonly MotTestRecord[]): string {
  const latest = history.at(-1);
  if (line && latest && line.faults.length > 0) {
    const date = formatDate(latest.completedDate);
    const fixed = line.faults.filter(isFixedDuringTest);
    if (fixed.length > 0) {
      return `The MOT on ${date} recorded ${quoted(fixed)}, and says that it was put right at the test station. Why is this needed again?`;
    }
    // Anything that is not on the latest test comes from a failed test before it.
    const onLatest = new Set(latestFaults(history).map(({ text }) => text));
    const earlier = line.faults.filter(({ text }) => !onLatest.has(text));
    if (earlier.length > 0) {
      const days = [...new Set(earlier.map(({ completedDate }) => completedDate))].sort();
      const failed = days.map(
        (day) =>
          `on ${formatDate(day)} with ${quoted(earlier.filter(({ completedDate }) => completedDate === day))}`,
      );
      const passed =
        days.length === 1 && days[0] === latest.completedDate
          ? "passed a retest that day"
          : `passed on ${date}`;
      return `The car failed its MOT ${list.format(failed)}, then ${passed}. Why is this needed now?`;
    }
    const recorded = `The MOT on ${date} recorded ${quoted(line.faults)}.`;
    return line.kind === "matched"
      ? `${recorded} Is this work for that?`
      : `${recorded} What is the rest of this line for?`;
  }
  switch (line?.kind) {
    case "unclear":
      return "Can you tell me exactly which part this is for, and why it is needed?";
    case "none":
      return "Why is this needed, and can you show me?";
    default:
      return "What does this cover, and why is it needed?";
  }
}

export function thingsToAsk({
  lines,
  history,
  sums,
}: {
  lines: readonly { text: string; amount: number }[];
  /** Empty when the lines were not compared with an MOT. */
  history: readonly MotTestRecord[];
  sums: { question: string; mayBeRounding: boolean } | null;
}): AskAbout[] {
  const compared =
    history.length > 0
      ? compareWithMot(
          lines.map(({ text }) => text),
          lastMotFaults(history),
        ).lines
      : [];
  const things = lines.map(({ text, amount }, index): AskAbout => {
    const line = compared[index];
    // The garage does not know our line numbers, but it knows its own prices.
    const label = text || `The line for ${formatMoney(amount)}`;
    const question = questionFor(line, history);
    const isAnswered = line?.kind === "matched" && question.endsWith("Is this work for that?");
    return {
      id: `line-${index}`,
      label,
      question: `${label}: ${question}`,
      isSuggested: line !== undefined && !isAnswered,
    };
  });
  return sums
    ? [
        {
          id: "sums",
          label: "The VAT and the total",
          question: sums.question,
          isSuggested: !sums.mayBeRounding,
        },
        ...things,
      ]
    : things;
}

/** A polite first draft. The driver reads it, changes it and sends it without Kerbscope. */
export function garageMessage(questions: readonly string[], plate: string): string {
  const many = questions.length > 1;
  return [
    "Hello,",
    `Thank you for the quote${plate ? ` for ${plate}` : ""}. Before I decide, can you help me with ${many ? "these questions" : "this question"}?`,
    questions.map((question) => (many ? `- ${question}` : question)).join("\n"),
    "Please wait for my answer before you start any work on the quote.",
    "Thank you.",
  ].join("\n\n");
}
