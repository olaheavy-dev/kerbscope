import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/** What a person can ask for when no AI could choose. The API uses the same names. */
export type HelpTopic = "History" | "Quote" | "Rights" | "Letter";

export const TOPICS: readonly { topic: HelpTopic; label: string }[] = [
  { topic: "History", label: "Car history and MOT" },
  { topic: "Quote", label: "A garage quote" },
  { topic: "Rights", label: "Your rights" },
  { topic: "Letter", label: "Write a letter" },
];

const LABEL_BY_SPECIALIST: Record<string, string> = {
  "mot-history-analyst": "Car history and MOT",
  "mechanic-quote-auditor": "Garage quote",
  "consumer-rights-specialist": "Your rights",
  "advocate-letter-drafter": "Letter",
};

const RECORDS: Record<string, string> = {
  dvla_ves_lookup: "DVLA vehicle record",
  dvsa_mot_history: "DVSA MOT history",
};

const CHECKS: Record<string, string> = {
  verify_mileage_and_ulez: "mileage and ULEZ",
  verify_quote_math: "quote total and VAT",
  verify_cra_eligibility: "dates for your buyer rights",
  lookup_obd_code: "fault code",
};

/** A search only finds the sources that the answer already lists. */
const SEARCH = "search_uk_knowledge";

export const isTopicNeeded = (result: AgentRunResult) => result.status === "TopicNeeded";

/** Not about used cars. Our code wrote the reply, and the page offers the topics. */
export const isOffTopic = (result: AgentRunResult) => result.status === "OffTopic";

/** A reply in our own words that checked nothing: off topic, or a hello, a thank you or a goodbye. */
export const isScopeReply = (result: AgentRunResult) =>
  isOffTopic(result) || result.status === "Greeting";

export const answerTitle = (result: AgentRunResult) =>
  LABEL_BY_SPECIALIST[result.handoff.toAgentId] ?? "Answer";

const TOPIC_BY_SPECIALIST: Record<string, HelpTopic> = {
  "mot-history-analyst": "History",
  "mechanic-quote-auditor": "Quote",
  "consumer-rights-specialist": "Rights",
  "advocate-letter-drafter": "Letter",
};

export const answerTopic = (result: AgentRunResult): HelpTopic | undefined =>
  TOPIC_BY_SPECIALIST[result.handoff.toAgentId];

/** How the answer was made, in plain words and in order. */
export function howItWasMade(result: AgentRunResult): string[] {
  const topic = answerTitle(result);
  const { reasonCode } = result.handoff;
  const steps: string[] = [];
  if (reasonCode === "ai-chosen") {
    steps.push(`AI read your question and chose the topic: ${topic}.`);
  } else if (reasonCode === "topic-chosen" || reasonCode === "letter-button-pressed") {
    steps.push(`You chose the topic: ${topic}.`);
  }
  const receipts = result.toolReceipts.filter(({ toolName }) => toolName !== SEARCH);
  const named = (labels: Record<string, string>, isDone: boolean) => [
    ...new Set(
      receipts.flatMap(({ toolName, succeeded }) =>
        succeeded === isDone && labels[toolName] ? [labels[toolName]] : [],
      ),
    ),
  ];
  const line = (start: string, names: string[]) => {
    if (names.length > 0) steps.push(`${start}: ${names.join(", ")}.`);
  };
  line("Records used", named(RECORDS, true));
  line("Checks done", named(CHECKS, true));
  line("No result from", named({ ...RECORDS, ...CHECKS }, false));
  if (
    receipts.some(({ toolName, succeeded }) => succeeded && !RECORDS[toolName] && !CHECKS[toolName])
  ) {
    steps.push("Another check was done.");
  }
  steps.push(
    result.synthesisMode?.startsWith("llm-")
      ? `AI${result.modelId ? ` (${result.modelId})` : ""} chose which facts to show. Fixed rules put this answer together. AI did not write it.`
      : "Fixed rules put this answer together. AI did not write it.",
  );
  return steps;
}
