import { TOPIC_ICON } from "@/components/AnswerDetails";
import { CarIcon, ChatIcon } from "@/components/Icons";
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
  const offTopic = isOffTopic(result);
  const Tile = offTopic ? CarIcon : ChatIcon;
  return (
    <article aria-label="Answer" className={CARD_CLASS}>
      <div className="flex items-start gap-3">
        <span className="bg-accent-soft text-accent-primary grid h-9 w-9 shrink-0 place-items-center rounded-md">
          <Tile className="h-5 w-5" />
        </span>
        <p className="text-text-primary min-h-9 content-center text-base leading-relaxed text-pretty">
          {result.summary}
        </p>
      </div>
      {offTopic ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {TOPICS.map(({ topic, label }) => {
            const Icon = TOPIC_ICON[topic];
            return (
              <button
                key={topic}
                type="button"
                disabled={busy}
                onClick={() => onOpen(topic)}
                className={`${CHIP_CLASS} py-2 text-left`}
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
