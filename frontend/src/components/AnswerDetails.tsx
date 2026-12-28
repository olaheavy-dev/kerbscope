"use client";

import { useEffect, useId, useRef } from "react";
import {
  CarIcon,
  ChevronDownIcon,
  LetterIcon,
  LinkOutIcon,
  ScalesIcon,
  WrenchIcon,
} from "@/components/Icons";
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
      className="border-border-secondary bg-bg-primary flex flex-col gap-3 rounded-lg border p-4"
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
              className="border-border-secondary bg-bg-tertiary text-text-primary hover:bg-surface-hover inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-4 py-2 text-left text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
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

/** The sources, then how the answer was made, which stays closed until opened. */
export function AnswerDetails({ result }: { result: AgentRunResult }) {
  return (
    <>
      {result.citations.length > 0 ? (
        <div>
          <p className="text-text-secondary text-sm font-semibold">Where this comes from</p>
          <ul>
            {result.citations.map((citation, index) => (
              <li key={`${citation.sectionRef}-${index}`} className="text-sm">
                {citation.canonicalUrl ? (
                  <a
                    href={citation.canonicalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-text-link inline-flex min-h-11 items-center underline underline-offset-2"
                  >
                    {citation.title} ({citation.sectionRef})
                    <LinkOutIcon className="ml-1.5 inline h-4 w-4" />
                  </a>
                ) : (
                  <span className="text-text-secondary">
                    {citation.title} ({citation.sectionRef})
                  </span>
                )}
                {citation.licence ? (
                  <span className="text-text-secondary block text-xs">
                    {citation.licence === "OGL-3.0"
                      ? "Open Government Licence v3.0"
                      : citation.licence}
                  </span>
                ) : null}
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
