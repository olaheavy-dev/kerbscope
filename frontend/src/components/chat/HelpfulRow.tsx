"use client";

import { LimitLine } from "@/components/ErrorBox";
import { limitOf } from "@/lib/vehicles/limits";
import { useEffect, useId, useRef, useState } from "react";

import { CHIP_CLASS } from "@/components/chat/cardClasses";
import {
  CheckIcon,
  HelpIcon,
  MissingIcon,
  ShieldAlertIcon,
  SpeechIcon,
  ThumbDownIcon,
  ThumbUpIcon,
  WarningIcon,
} from "@/components/Icons";
import { REASONS, saveRating, type RatingReason } from "@/lib/assistant/ratings";
import { isBusyElsewhere } from "@/lib/focus";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

/** Finished answers. A new status, such as a reply that is not about cars, has no row until it is added. */
const RATED = ["Completed", "EvidenceUnavailable"];

const PRESSABLE_CLASS = `${CHIP_CLASS} py-2 text-left aria-pressed:bg-cta-bg aria-pressed:text-cta-ink aria-pressed:border-transparent aria-pressed:hover:bg-cta-hover`;

const REASON_ICON: Record<RatingReason, typeof HelpIcon> = {
  NotAnswered: HelpIcon,
  LooksWrong: ShieldAlertIcon,
  HardToUnderstand: SpeechIcon,
  Missing: MissingIcon,
};

interface Choice {
  isHelpful: boolean;
  reasons: RatingReason[];
}

const THANKS_CLASS = "text-text-primary flex items-center gap-2 text-base font-semibold";
const THANKS = (
  <>
    <CheckIcon />
    Thank you.
  </>
);

/** "Was this helpful?" under an answer (#281). */
export function HelpfulRow({ result }: { result: AgentRunResult }) {
  return RATED.includes(result.status) ? (
    <Row key={result.runId} topic={result.handoff.toAgentId} factIds={result.factIds ?? []} />
  ) : null;
}

function Row({ topic, factIds }: { topic: string; factIds: string[] }) {
  const headingId = useId();
  /** What the buttons show: the newest choice, which can still be on its way. */
  const [shown, setShown] = useState<Choice | null>(null);
  const [saved, setSaved] = useState<Choice | null>(null);
  /** What to say when the choice was not saved, and null when nothing is wrong. */
  const [failure, setFailure] = useState<string | null>(null);
  const hasFailed = failure !== null;
  /** The focus says "Thank you." for a "Yes", unless the person has moved on. Then a live region does. */
  const [thanksTakesFocus, setThanksTakesFocus] = useState(false);
  const idRef = useRef<string | null>(null);
  const savedRef = useRef<Choice | null>(null);
  const queueRef = useRef(Promise.resolve());
  const newestRef = useRef(0);
  /** Where the keyboard goes once the button that was pressed has gone. */
  const focusRef = useRef<"reasons" | "thanks" | "no" | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  /** What had the focus when the person pressed the button. */
  const atPressRef = useRef<Element | null>(null);
  const reasonsRef = useRef<HTMLParagraphElement>(null);
  const thanksRef = useRef<HTMLParagraphElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const failedRef = useRef<HTMLParagraphElement>(null);
  const limitRef = useRef<HTMLDivElement>(null);

  const limit = failure ? limitOf(failure) : null;
  const isAskingWhy = shown?.isHelpful === false;
  const isDone = shown?.isHelpful === true && saved?.isHelpful === true;
  // The focus or a live region says the thanks, never both.
  const saysAloud = (isAskingWhy && saved !== null) || (isDone && !thanksTakesFocus);

  useEffect(() => {
    const wanted = focusRef.current;
    const target = { reasons: reasonsRef, thanks: thanksRef, no: noRef };
    const element = wanted ? target[wanted].current : null;
    if (!element) return;
    focusRef.current = null;
    if (isBusyElsewhere(rowRef.current, atPressRef.current)) return;
    element.focus();
    // All the reasons, not only their heading, clear of the bar at the bottom.
    if (wanted === "reasons") element.parentElement?.scrollIntoView?.({ block: "nearest" });
  }, [isAskingWhy, isDone, hasFailed]);

  useEffect(() => {
    if (hasFailed && !isBusyElsewhere(rowRef.current, atPressRef.current)) {
      (limitRef.current ?? failedRef.current)?.scrollIntoView?.({ block: "nearest" });
    }
  }, [hasFailed]);

  function choose(next: Choice) {
    atPressRef.current = document.activeElement;
    setShown(next);
    setFailure(null);
    const turn = ++newestRef.current;
    // One at a time, each with everything chosen so far, so a late "No" cannot replace a reason.
    queueRef.current = queueRef.current.then(async () => {
      let isSaved = false;
      let refusal: string | undefined;
      try {
        // A browser can lack this, for example on an address that is not secure.
        idRef.current ??= crypto.randomUUID();
        ({ isSaved, refusal } = await saveRating({ id: idRef.current, topic, factIds, ...next }));
      } catch {
        // Not saved, and the person is told below.
      }
      if (isSaved) savedRef.current = next;
      if (turn !== newestRef.current) return;
      const last = savedRef.current;
      // What was saved before can still be true of the buttons, unless "Yes" and "No" differ.
      const kept = last?.isHelpful === next.isHelpful ? last : null;
      if (kept?.isHelpful)
        setThanksTakesFocus(!isBusyElsewhere(rowRef.current, atPressRef.current));
      setShown(kept);
      setSaved(kept);
      if (isSaved) return;
      if (!kept) focusRef.current = next.isHelpful ? null : "no";
      setFailure(refusal ?? "We could not save that. Your answer is still here.");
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
      <div aria-live="polite" className={saysAloud ? undefined : "sr-only"}>
        {saysAloud ? <p className={THANKS_CLASS}>{THANKS}</p> : null}
      </div>
      {isDone && thanksTakesFocus ? (
        <p ref={thanksRef} tabIndex={-1} className={THANKS_CLASS}>
          {THANKS}
        </p>
      ) : null}
      {isDone ? null : isAskingWhy ? (
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex scroll-mt-16 scroll-mb-(--bar-room) flex-col gap-2.5"
        >
          <p ref={reasonsRef} id={headingId} tabIndex={-1} className="text-text-primary text-base">
            What was wrong? (optional)
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {REASONS.map(({ reason, label }) => {
              const Icon = REASON_ICON[reason];
              return (
                <button
                  key={reason}
                  type="button"
                  aria-pressed={pressedReasons.includes(reason)}
                  onClick={() => toggle(reason)}
                  className={PRESSABLE_CLASS}
                >
                  <Icon />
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
          {/* One group: they part only when a line cannot hold both. */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={shown?.isHelpful === true}
              onClick={() => {
                // A second press while the first is on its way could fail beside its "Thank you.".
                if (shown?.isHelpful) return;
                focusRef.current = "thanks";
                choose({ isHelpful: true, reasons: [] });
              }}
              className={PRESSABLE_CLASS}
            >
              <ThumbUpIcon />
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
              className={PRESSABLE_CLASS}
            >
              <ThumbDownIcon />
              No
            </button>
          </div>
        </div>
      )}
      {limit ? (
        <div ref={limitRef} className="scroll-mb-40">
          <LimitLine limit={limit} />
        </div>
      ) : hasFailed ? (
        <p
          ref={failedRef}
          role="alert"
          className="text-status-danger flex scroll-mb-(--bar-room) items-start gap-2 text-base"
        >
          <WarningIcon className="mt-1 h-4 w-4 shrink-0" />
          {failure}
        </p>
      ) : null}
    </div>
  );
}
