import type { components } from "@/lib/api/schema";
import type { HelpTopic } from "@/lib/assistant/topics";

type EarlierQuestion = components["schemas"]["EarlierQuestion"];

/** One question of this chat. It is only in this open page: nothing saves it. */
export interface Asked {
  /** Its turn in the chat. */
  id: number;
  question: string;
  /** The car that it was about, without a space. */
  plate?: string;
  topic?: HelpTopic;
  /** Which checked facts the answer showed, by id. */
  factIds?: string[];
  /** The turn that says what this question was about, when the server said that this one does not. */
  goesOnFrom?: number;
}

// The server has the same limits: EarlierQuestions.cs. Change both together.
const MOST = 3;
const MOST_CHARACTERS = 1_000;

const TOPIC_BY_SPECIALIST: Record<string, HelpTopic> = {
  "mot-history-analyst": "History",
  "mechanic-quote-auditor": "Quote",
  "consumer-rights-specialist": "Rights",
  "advocate-letter-drafter": "Letter",
};

export const topicOf = (specialist: string): HelpTopic | undefined =>
  TOPIC_BY_SPECIALIST[specialist];

/**
 * The last few questions about the same car, or about no car. They stop at the first turn that cannot go with them, whatever
 * the reason: "that" can be about it, and the server must not take an older question for the last one (#590). Each turn has
 * the next number, so a turn that is not in the list leaves a gap.
 */
function lastOf(asked: readonly Asked[], before: number, plate?: string): Asked[] {
  const last: Asked[] = [];
  let next = before;
  for (const one of [...asked].reverse()) {
    const fits = one.id === next - 1 && one.question.trim() && (!one.plate || one.plate === plate);
    if (!fits || last.length === MOST) break;
    last.unshift(one);
    next = one.id;
  }
  return last;
}

/** The turn of the question with this number in what `earlierFor` sent. */
export const turnOf = (
  asked: readonly Asked[],
  before: number,
  plate: string | undefined,
  number: number | null | undefined,
): number | undefined => (number ? lastOf(asked, before, plate)[number - 1]?.id : undefined);

/**
 * What goes with a new question, so that "is that expensive to fix?" is understood: the last few questions about the
 * same car, or about no car. `before` is the turn of the new question.
 */
export function earlierFor(
  asked: readonly Asked[],
  before: number,
  plate?: string,
): EarlierQuestion[] {
  const last = lastOf(asked, before, plate);
  return last.map(({ question, plate: its, topic, factIds, goesOnFrom }) => {
    // The list moves on with each question, so the number is worked out each time.
    const number = last.findIndex(({ id }) => id === goesOnFrom) + 1;
    return {
      question: question.slice(0, MOST_CHARACTERS),
      ...(topic ? { topic } : {}),
      ...(factIds?.length ? { factIds } : {}),
      ...(its ? { registrationNumber: its } : {}),
      ...(number ? { goesOnFrom: number } : {}),
    };
  });
}
