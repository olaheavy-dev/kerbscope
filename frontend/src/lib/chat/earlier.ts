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

/** The last few questions about the same car, or about no car. */
const lastOf = (asked: readonly Asked[], plate?: string) =>
  asked.filter((one) => one.question.trim() && (!one.plate || one.plate === plate)).slice(-MOST);

/** The turn of the question with this number in what `earlierFor` sent. */
export const turnOf = (
  asked: readonly Asked[],
  plate: string | undefined,
  number: number | null | undefined,
): number | undefined => (number ? lastOf(asked, plate)[number - 1]?.id : undefined);

/**
 * What goes with a new question, so that "is that expensive to fix?" is understood: the last few questions about the
 * same car, or about no car. A question about another car stays here.
 */
export function earlierFor(asked: readonly Asked[], plate?: string): EarlierQuestion[] {
  const last = lastOf(asked, plate);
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
