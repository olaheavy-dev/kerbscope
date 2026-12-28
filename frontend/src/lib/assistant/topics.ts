import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/** What a person can ask for when no AI could choose. The API uses the same names. */
export type HelpTopic = "History" | "Quote" | "Rights" | "Letter";

export const TOPICS: readonly { topic: HelpTopic; label: string }[] = [
  { topic: "History", label: "Car history and MOT" },
  { topic: "Quote", label: "A garage quote" },
  { topic: "Rights", label: "My rights" },
  { topic: "Letter", label: "Write a letter" },
];

const LABEL_BY_SPECIALIST: Record<string, string> = {
  "mot-history-analyst": "Car history and MOT",
  "mechanic-quote-auditor": "Garage quote",
  "consumer-rights-specialist": "Your rights",
  "advocate-letter-drafter": "Letter",
};

const CHECK_LABELS: Record<string, string> = {
  dvla_ves_lookup: "DVLA vehicle record",
  dvsa_mot_history: "DVSA MOT history",
  verify_mileage_and_ulez: "Mileage and ULEZ check",
  verify_quote_math: "Quote total and VAT",
  verify_cra_eligibility: "Dates for your buyer rights",
  lookup_obd_code: "Fault code list",
  search_uk_knowledge: "Search of guidance and law",
};

export const isTopicNeeded = (result: AgentRunResult) => result.status === "TopicNeeded";

/** Not about used cars. Our code wrote the reply, and the page offers the topics. */
export const isOffTopic = (result: AgentRunResult) => result.status === "OffTopic";

/** A reply in our own words that checked nothing: off topic, or a hello, a thank you or a goodbye. */
export const isScopeReply = (result: AgentRunResult) =>
  isOffTopic(result) || result.status === "Greeting";

export const answerTitle = (result: AgentRunResult) =>
  LABEL_BY_SPECIALIST[result.handoff.toAgentId] ?? "Answer";

/** How the answer was made, in plain words and in order. */
export function howItWasMade(result: AgentRunResult): string[] {
  const topic = answerTitle(result);
  const { reasonCode } = result.handoff;
  const steps: string[] = [];
  if (reasonCode === "ai-chosen") {
    steps.push(`An AI read your question and chose the topic: ${topic}.`);
  } else if (reasonCode === "topic-chosen" || reasonCode === "letter-button-pressed") {
    steps.push(`Your button chose the topic: ${topic}.`);
  }
  for (const { toolName, succeeded } of result.toolReceipts) {
    steps.push(
      `${CHECK_LABELS[toolName] ?? "Another check"}: ${succeeded ? "done" : "no result"}.`,
    );
  }
  steps.push(
    result.synthesisMode?.startsWith("llm-")
      ? `An AI${result.modelId ? ` (${result.modelId})` : ""} chose what to show. Kerbscope's code put the answer together from the records and sources, so no AI wrote any of it.`
      : "Kerbscope's code put the answer together from the records and sources. No AI wrote or ordered it.",
  );
  return steps;
}
