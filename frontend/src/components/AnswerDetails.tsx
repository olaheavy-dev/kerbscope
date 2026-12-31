"use client";

import { useEffect, useId, useRef } from "react";
import { CHIP_CLASS } from "@/components/chat/cardClasses";
import { CarIcon, ChevronDownIcon, LetterIcon, ScalesIcon, WrenchIcon } from "@/components/Icons";
import { SourceLink } from "@/components/SourceLink";
import { howItWasMade, TOPICS, type HelpTopic } from "@/lib/assistant/topics";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

export const TOPIC_ICON: Record<HelpTopic, typeof CarIcon> = {
  History: CarIcon,
  Quote: WrenchIcon,
  Rights: ScalesIcon,
  Letter: LetterIcon,
};

/** Shown when no AI could choose a topic. The question is kept, so nobody types it twice. */
export function TopicChoices({
  question,
  disabled,
  onChoose,
}: {
  question: string;
  disabled: boolean;
  onChoose: (topic: HelpTopic) => void;
}) {
  const id = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef(false);

  // The page needs an answer before it can go on, so keyboard and screen reader users are taken to
  // it, unless they are filling something in. An empty question box does not count.
  useEffect(() => {
    // Coming back to this page runs this again, and must not move the person.
    if (shownRef.current) return;
    shownRef.current = true;
    const field = document.activeElement?.closest("input, select, textarea");
    if (field && !(field instanceof HTMLInputElement && field.form && !field.value)) return;
    groupRef.current?.focus();
  }, []);

  return (
    <div
      ref={groupRef}
      role="group"
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-question`}
      data-testid="topic-choices"
      className="border-border-primary bg-bg-primary flex flex-col gap-3 rounded-lg border p-4"
    >
      <div>
        <p id={`${id}-title`} className="text-text-primary text-base font-bold">
          What do you need help with?
        </p>
        <p id={`${id}-question`} className="text-text-secondary mt-1 text-sm break-words">
          Your question: “{question}”
        </p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-2">
        {TOPICS.map(({ topic, label }) => {
          const Icon = TOPIC_ICON[topic];
          return (
            <button
              key={topic}
              type="button"
              disabled={disabled}
              onClick={() => onChoose(topic)}
              className={`${CHIP_CLASS} py-2 text-left`}
            >
              <Icon />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The sources that do not stand beside their own words. A search finds two passages, so when the whole answer is
 * passages, the others were found and not used.
 */
function otherSources({ citations, guides = [], factIds = [], draftLetter }: AgentRunResult) {
  if (guides.length > 0 && guides.length === factIds.length && !draftLetter) return [];
  return citations.filter(
    ({ sectionRef }) => !guides.some(({ citation }) => citation.sectionRef === sectionRef),
  );
}

/** The sources, then how the answer was made, which stays closed until opened. */
export function AnswerDetails({ result }: { result: AgentRunResult }) {
  const citations = otherSources(result);
  return (
    <>
      {citations.length > 0 ? (
        <div>
          <p className="text-text-secondary text-sm font-semibold">Where this comes from</p>
          <ul>
            {citations.map((citation, index) => (
              <li key={`${citation.sectionRef}-${index}`} className="text-sm">
                <SourceLink citation={citation} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <details className="border-border-primary group border-t">
        <summary className="text-text-secondary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <span>How Kerbscope worked this out</span>
          <ChevronDownIcon className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ol className="text-text-secondary list-decimal space-y-1.5 pb-2 pl-5 text-sm">
          {howItWasMade(result).map((step, index) => (
            <li key={index}>{step}</li>
          ))}
        </ol>
      </details>
    </>
  );
}
