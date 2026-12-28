"use client";

import { useEffect, useId, useRef, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/ChatCards";
import { CheckIcon, CrossIcon } from "@/components/Icons";
import { REASONS, saveRating, type RatingReason } from "@/lib/assistant/ratings";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/** Finished answers. A new status, such as a reply that is not about cars, has no row until it is added. */
const RATED = ["Completed", "EvidenceUnavailable", "PolicyBlocked"];

interface Choice {
  isHelpful: boolean;
  reasons: RatingReason[];
}

/** "Was this helpful?" under an answer (#281). */
export function HelpfulRow({ result }: { result: AgentRunResult }) {
  return RATED.includes(result.status) ? (
    <Row key={result.runId} topic={result.handoff.toAgentId} factIds={result.factIds ?? []} />
  ) : null;
}

function Row({ topic, factIds }: { topic: string; factIds: string[] }) {
  // Made here and not at the top of the file: this file and ChatCards import each other.
  const pressableClass = `${CHIP_CLASS} py-2 text-left aria-pressed:bg-cta-bg aria-pressed:text-cta-ink aria-pressed:border-transparent aria-pressed:hover:bg-cta-hover`;
  const headingId = useId();
  /** What the buttons show: the newest choice, which can still be on its way. */
  const [shown, setShown] = useState<Choice | null>(null);
  const [saved, setSaved] = useState<Choice | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const idRef = useRef<string | null>(null);
  const savedRef = useRef<Choice | null>(null);
  const queueRef = useRef(Promise.resolve());
  const newestRef = useRef(0);
  /** Where the keyboard goes once the button that was pressed has gone. */
  const focusRef = useRef<"reasons" | "thanks" | "no" | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const reasonsRef = useRef<HTMLParagraphElement>(null);
  const thanksRef = useRef<HTMLParagraphElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const failedRef = useRef<HTMLParagraphElement>(null);

  const isThanked = saved !== null;
  const isAskingWhy = shown?.isHelpful === false;
  const isDone = shown?.isHelpful === true && saved?.isHelpful === true;

  useEffect(() => {
    const wanted = focusRef.current;
    const target = { reasons: reasonsRef, thanks: thanksRef, no: noRef };
    const element = wanted ? target[wanted].current : null;
    if (!wanted || !element || (wanted === "thanks" && !isDone)) return;
    focusRef.current = null;
    // The person can have gone on to type or to read something else.
    const now = document.activeElement;
    if (now !== document.body && !rowRef.current?.contains(now)) return;
    element.focus();
    // All the reasons, not only their heading, clear of the bar at the bottom.
    if (wanted === "reasons") element.parentElement?.scrollIntoView?.({ block: "nearest" });
  }, [isAskingWhy, isDone, hasFailed]);

  useEffect(() => {
    if (hasFailed) failedRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [hasFailed]);

  function choose(next: Choice) {
    setShown(next);
    setHasFailed(false);
    const turn = ++newestRef.current;
    // One at a time, each with everything chosen so far, so a late "No" cannot replace a reason.
    queueRef.current = queueRef.current.then(async () => {
      idRef.current ??= crypto.randomUUID();
      const isSaved = await saveRating({ id: idRef.current, topic, factIds, ...next });
      if (isSaved) savedRef.current = next;
      if (turn !== newestRef.current) return;
      if (isSaved) {
        setSaved(next);
        return;
      }
      if (!savedRef.current) focusRef.current = next.isHelpful ? null : "no";
      setShown(savedRef.current);
      setHasFailed(true);
    });
  }

  const pressedReasons = shown?.reasons ?? [];
  const toggle = (reason: RatingReason) =>
    choose({
      isHelpful: false,
      reasons: REASONS.map((one) => one.reason).filter(
        (one) => pressedReasons.includes(one) !== (one === reason),
      ),
    });

  return (
    <div ref={rowRef} className="border-border-primary flex flex-col gap-2.5 border-t pt-3">
      {/* Always here, so that a screen reader hears the words when they arrive. */}
      <p
        ref={thanksRef}
        tabIndex={-1}
        aria-live="polite"
        className={isThanked ? "text-text-primary text-base font-semibold" : "sr-only"}
      >
        {isThanked ? "Thank you." : ""}
      </p>
      {isDone ? null : isAskingWhy ? (
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex scroll-mt-16 scroll-mb-40 flex-col gap-2.5"
        >
          <p ref={reasonsRef} id={headingId} tabIndex={-1} className="text-text-primary text-base">
            What was wrong? You can skip this.
          </p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map(({ reason, label }) => {
              const isPressed = pressedReasons.includes(reason);
              return (
                <button
                  key={reason}
                  type="button"
                  aria-pressed={isPressed}
                  onClick={() => toggle(reason)}
                  className={pressableClass}
                >
                  {isPressed ? <CheckIcon /> : null}
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div role="group" aria-labelledby={headingId} className="flex flex-wrap items-center gap-2">
          <p id={headingId} className="text-text-primary mr-1 text-base font-semibold">
            Was this helpful?
          </p>
          <button
            type="button"
            aria-pressed={shown?.isHelpful === true}
            onClick={() => {
              focusRef.current = "thanks";
              choose({ isHelpful: true, reasons: [] });
            }}
            className={pressableClass}
          >
            <CheckIcon />
            Yes
          </button>
          <button
            ref={noRef}
            type="button"
            aria-pressed={false}
            onClick={() => {
              focusRef.current = "reasons";
              choose({ isHelpful: false, reasons: [] });
            }}
            className={pressableClass}
          >
            <CrossIcon />
            No
          </button>
        </div>
      )}
      {hasFailed ? (
        <p ref={failedRef} role="alert" className="text-status-danger scroll-mb-40 text-base">
          We could not save that. Your answer is still here.
        </p>
      ) : null}
    </div>
  );
}
