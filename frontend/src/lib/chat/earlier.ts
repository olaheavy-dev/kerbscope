import type { components } from "@/lib/api/schema";
import type { HelpTopic } from "@/lib/assistant/topics";

type EarlierQuestion = components["schemas"]["EarlierQuestion"];

/** One question of this chat. It is only in this open page: nothing saves it. */
export interface Asked {
  question: string;
  /** The car that it was about, without a space. */
  plate?: string;
  topic?: HelpTopic;
  /** Which checked facts the answer showed, by id. */
  factIds?: string[];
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
 * What goes with a new question, so that "is that expensive to fix?" is understood: the last few questions about the
 * same car, or about no car. A question about another car stays here.
 */
export function earlierFor(asked: readonly Asked[], plate?: string): EarlierQuestion[] {
  return asked
    .filter((one) => one.question.trim() && (!one.plate || one.plate === plate))
    .slice(-MOST)
    .map(({ question, plate: its, topic, factIds }) => ({
      question: question.slice(0, MOST_CHARACTERS),
      ...(topic ? { topic } : {}),
      ...(factIds?.length ? { factIds } : {}),
      ...(its ? { registrationNumber: its } : {}),
    }));
}
