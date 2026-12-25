import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { latestFaults } from "@/lib/vehicles/faults";

import { type MotLine, compareWithMot } from "../motLines";

/** One line of a garage quote, and what the last MOT recorded, written without sight of the code. */
export interface Question {
  id: string;
  line: string;
  defects: string[];
  expected: string;
  /** Every answer that is right, when a careful person could give more than one. */
  accept: string[];
  why: string;
}

export function answerTo({ line, defects }: Question): MotLine["kind"] {
  const history = [
    {
      testNumber: "1",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 1,
      defects: defects.map((text) => ({ text, zone: "general", severity: "ADVISORY" })),
    } as unknown as MotTestRecord,
  ];
  return compareWithMot([line], latestFaults(history)).lines[0]!.kind;
}

export function score(questions: readonly Question[]) {
  const answers = questions.map((question) => ({ ...question, answer: answerTo(question) }));
  const wrong = answers.filter(({ accept, answer }) => !accept.includes(answer));
  return {
    wrong,
    /** The worst mistake: "Looks like this MOT item" when it is not. */
    falseMatches: wrong.filter(({ answer }) => answer === "matched" || answer === "partly"),
    /** The next worst: "no match" when the MOT recorded it. */
    falseNones: wrong.filter(({ answer }) => answer === "none"),
  };
}
