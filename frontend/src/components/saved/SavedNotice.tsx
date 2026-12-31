"use client";

import { useEffect, useEffectEvent, useState } from "react";

import { CheckIcon } from "@/components/Icons";
import { ViewButton } from "@/components/saved/SaveButton";
import type { Notice } from "@/components/saved/useSaving";
import { SAVE } from "@/lib/saved/words";

/** Long enough to read it and to reach "View". My cars in the header does the same afterwards. Our own choice. */
const SHOWN_MS = 10_000;

/**
 * Says what was saved, above the question box. It must be inside a positioned element. The words for a screen reader
 * are always on the page, because a new live region is often not read.
 */
export function SavedNotice({ notice, onDone }: { notice: Notice | null; onDone: () => void }) {
  return (
    // On a low screen the question box is not at the bottom of the window, so the notice stands there by itself.
    <div className="pointer-events-none absolute inset-x-0 bottom-full z-30 flex justify-center px-4 pb-3 [@media(max-height:31.99rem)]:fixed [@media(max-height:31.99rem)]:bottom-0">
      <p role="status" className="sr-only left-0">
        {/* A new key, so that the same words are read again. */}
        {notice ? <span key={notice.number}>{notice.words}</span> : null}
      </p>
      {notice ? <Shown key={notice.number} notice={notice} onDone={onDone} /> : null}
    </div>
  );
}

/** One notice, for as long as it shows. */
function Shown({ notice, onDone }: { notice: Notice; onDone: () => void }) {
  /** The mouse or the keyboard is on it, so it stays. */
  const [isHeld, setIsHeld] = useState(false);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (isHeld) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(() => {
        // My cars gives the focus back to "View" when it closes, so the notice waits for that.
        if (document.querySelector("dialog[open]")) wait();
        else done();
      }, SHOWN_MS);
    };
    wait();
    return () => clearTimeout(timer);
  }, [isHeld]);

  if (notice.isSpoken) return null;
  return (
    <div
      data-testid="saved-notice"
      onPointerEnter={() => setIsHeld(true)}
      onPointerLeave={() => setIsHeld(false)}
      onFocus={() => setIsHeld(true)}
      onBlur={() => setIsHeld(false)}
      className="bg-text-primary text-bg-primary pointer-events-auto inline-flex min-h-12 max-w-full flex-wrap items-center gap-x-2.5 rounded-3xl py-0.5 pr-2 pl-5 text-base font-semibold shadow-lg transition-[opacity,translate] duration-200 starting:translate-y-2 starting:opacity-0"
    >
      <span aria-hidden="true" className="flex min-w-0 items-center gap-2.5 py-2">
        <CheckIcon className="h-5 w-5 shrink-0" />
        <span className="min-w-0">{notice.words}</span>
      </span>
      <ViewButton
        label={SAVE.view}
        className="hover:bg-bg-primary/15 min-h-11 cursor-pointer rounded-full px-3 font-bold underline underline-offset-4 focus-visible:!outline-current"
      />
    </div>
  );
}
