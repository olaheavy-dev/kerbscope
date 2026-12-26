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

/** What each line gets when the last MOT recorded these defects. */
export function compareAll(lines: readonly string[], defects: readonly string[]): MotLine[] {
  const history = [
    {
      testNumber: "1",
      completedDate: "2026-03-14",
      result: "PASSED",
      odometerMiles: 1,
      defects: defects.map((text) => ({ text, zone: "general", severity: "ADVISORY" })),
    } as unknown as MotTestRecord,
  ];
  return compareWithMot(lines, latestFaults(history)).lines;
}

export const answerTo = ({ line, defects }: Question): MotLine["kind"] =>
  compareAll([line], defects)[0]!.kind;

/** How sure each answer is that the MOT recorded the line. */
const CLAIM = { matched: 2, partly: 1 } as Record<string, number>;
const claimOf = (answer: string) => CLAIM[answer] ?? 0;

export function score(questions: readonly Question[]) {
  const wrong = questions
    .map((question) => ({ ...question, answer: answerTo(question) }))
    .filter(({ accept, answer }) => !accept.includes(answer));
  return {
    wrong,
    /** It says that more of the line was recorded than any right answer does. */
    overclaimed: wrong.filter(
      ({ accept, answer }) => claimOf(answer) > Math.max(...accept.map(claimOf)),
    ),
    /** It says "no match" when the MOT recorded the line, or may have. */
    missed: wrong.filter(({ answer }) => answer === "none"),
  };
}
