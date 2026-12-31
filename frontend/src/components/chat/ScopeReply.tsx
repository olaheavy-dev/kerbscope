import { TOPIC_ICON } from "@/components/AnswerDetails";
import { CarIcon, SumsIcon } from "@/components/Icons";
import { CARD_CLASS, CHIP_CLASS } from "@/components/chat/ChatCards";
import { HelloPanel } from "@/components/chat/ToolPictures";
import { isOffTopic, TOPICS, type HelpTopic } from "@/lib/assistant/topics";
import { IconTile } from "@/components/IconTile";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/** What a reply can open: the topics of the assistant, and the finance check, which the assistant does not answer. */
export type ReplyTopic = HelpTopic | "Finance";

const CHOICES: readonly { topic: ReplyTopic; label: string }[] = [
  ...TOPICS.slice(0, 2),
  { topic: "Finance", label: "Finance offer" },
  ...TOPICS.slice(2),
];

/** Two by two under the first one, or one below another. The width of their place decides, not that of the screen. */
const NARROW_CLASS =
  "grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.25rem),1fr))] gap-2 @max-md:*:px-3";
/** One line after another. */
const HELLO_CLASS = `${NARROW_CLASS} @max-md:*:first:col-span-full @md:flex @md:flex-wrap`;
/** Two and then three, which fill both lines. The longest words are in the first line. */
const OFF_TOPIC_CLASS = `${NARROW_CLASS} @max-lg:*:first:col-span-full @lg:grid-cols-6 @lg:*:col-span-2 @lg:*:nth-[-n+2]:col-span-3`;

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
  onOpen: (topic: ReplyTopic) => void;
}) {
  const buttons = CHOICES.map(({ topic, label }) => {
    const Icon = topic === "Finance" ? SumsIcon : TOPIC_ICON[topic];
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
        <div className="@container">
          <div className={OFF_TOPIC_CLASS}>{buttons}</div>
        </div>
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
          <div className="@container">
            <div className={HELLO_CLASS}>{buttons}</div>
          </div>
        </div>
      </div>
    </article>
  );
}
