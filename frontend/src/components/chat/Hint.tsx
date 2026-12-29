import { useRef, useState } from "react";

import { SignpostIcon } from "@/components/Icons";
import { type HintKind, HINTS } from "@/lib/help/tour";

/**
 * The first card of each kind has the hint. Kept in memory only, so it is gone when the page is closed or loaded
 * again, and nothing is stored on the device.
 */
const owners = new Map<HintKind, object>();

function isFirst(kind: HintKind, owner: object): boolean {
  if (!owners.has(kind)) owners.set(kind, owner);
  return owners.get(kind) === owner;
}

/** One short line under a card's buttons, about something that the card does not say. */
export function Hint({ kind }: { kind: HintKind }) {
  const [owner] = useState(() => ({}));
  const [hasHint] = useState(() => isFirst(kind, owner));
  const [isHidden, setIsHidden] = useState(false);
  const placeRef = useRef<HTMLSpanElement>(null);
  if (!hasHint) return null;
  return (
    // No box of its own, so a hidden hint leaves no gap in the card.
    <div className="contents">
      <span ref={placeRef} tabIndex={-1} role="status" className="sr-only">
        {isHidden ? "Hint hidden" : ""}
      </span>
      {isHidden ? null : (
        <div className="text-text-secondary flex items-center gap-2.5 text-sm leading-snug">
          <SignpostIcon className="text-accent-primary h-5 w-5 shrink-0" />
          <p className="min-w-0 text-pretty">{HINTS[kind]}</p>
          <button
            type="button"
            onClick={() => {
              // The button goes, so the keyboard goes on from its place.
              placeRef.current?.focus({ preventScroll: true });
              setIsHidden(true);
            }}
            aria-label="Hide this hint"
            className="hover:bg-surface-hover text-text-primary min-h-11 min-w-11 shrink-0 cursor-pointer rounded-md px-2 text-sm font-semibold underline underline-offset-4"
          >
            Hide
          </button>
        </div>
      )}
    </div>
  );
}
