import { TOPIC_ICON } from "@/components/AnswerDetails";
import { CarIcon } from "@/components/Icons";
import { CARD_CLASS, CHIP_CLASS } from "@/components/chat/ChatCards";
import { HelloPanel } from "@/components/chat/ToolPictures";
import { isOffTopic, TOPICS, type HelpTopic } from "@/lib/assistant/topics";
import { IconTile } from "@/components/IconTile";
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
  const buttons = TOPICS.map(({ topic, label }) => {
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
  });
  if (isOffTopic(result))
    return (
      <article aria-label="Answer" className={CARD_CLASS}>
        <div className="flex items-start gap-3">
          <IconTile Icon={CarIcon} size="small" />
          <p className="text-text-primary min-h-9 content-center text-base leading-relaxed text-pretty">
            {result.summary}
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">{buttons}</div>
      </article>
    );
  return (
    <article
      aria-label="Answer"
      className="border-border-primary bg-bg-secondary @container min-w-0 rounded-lg border"
    >
      <div className="flex flex-col @xl:flex-row">
        <HelloPanel />
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 p-4 @xl:p-6">
          <p className="text-text-primary text-xl leading-snug font-bold tracking-tight text-balance">
            {result.summary}
          </p>
          <div className="grid gap-2 @sm:grid-cols-2 @xl:grid-cols-1 @3xl:grid-cols-2">
            {buttons}
          </div>
        </div>
      </div>
    </article>
  );
}
