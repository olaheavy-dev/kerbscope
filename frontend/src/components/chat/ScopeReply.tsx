import { TOPIC_ICON } from "@/components/AnswerDetails";
import { CARD_CLASS, CHIP_CLASS } from "@/components/chat/ChatCards";
import { isOffTopic, TOPICS, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/**
 * The reply to a question that is not about used cars, or to a greeting. Each topic button opens its tool:
 * the question is never sent again, because with a topic it would get facts about the car.
 */
export function ScopeReply({
  result,
  busy,
  onOpen,
}: {
  result: AgentRunResult;
  busy: boolean;
  onOpen: (topic: HelpTopic) => void;
}) {
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <p className="text-text-primary text-base leading-relaxed">{result.summary}</p>
      {isOffTopic(result) ? (
        <div className="flex flex-wrap gap-2.5">
          {TOPICS.map(({ topic, label }) => {
            const Icon = TOPIC_ICON[topic];
            return (
              <button
                key={topic}
                type="button"
                disabled={busy}
                onClick={() => onOpen(topic)}
                className={CHIP_CLASS}
              >
                <Icon />
                {label}
              </button>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}
