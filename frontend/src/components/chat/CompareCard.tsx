"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { CompareIcon } from "@/components/Icons";
import { CARD_CLASS, CHIP_CLASS } from "@/components/chat/ChatCards";
import {
  CompareCars,
  CompareLimits,
  CompareQuestions,
  CompareRows,
  HowTheyDiffer,
} from "@/components/CompareView";
import { DetailsDialog } from "@/components/DetailsDialog";
import { shortNames } from "@/lib/compare/checks";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

/** Two cars in the chat: the answer first, and every check in a large window. */
export function CompareCard({
  pair,
  takesFocus,
  busy,
  onOpen,
  onChange,
  hint,
}: {
  pair: CarPair;
  /** False when the person has moved on to something else. */
  takesFocus: boolean;
  busy: boolean;
  onOpen: (audit: VehicleAuditResponse) => void;
  onChange: () => void;
  hint?: ReactNode;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const shownRef = useRef(false);
  const [first, second] = shortNames(pair);

  useEffect(() => {
    // This takes the place of the form, so the button that was pressed is gone. Once only: this runs again
    // each time the person comes back to the page.
    if (shownRef.current) return;
    shownRef.current = true;
    if (takesFocus) cardRef.current?.focus();
  }, [takesFocus]);

  return (
    <article
      ref={cardRef}
      tabIndex={-1}
      aria-label={`${first} and ${second} compared`}
      className={`${CARD_CLASS} outline-none`}
    >
      <HowTheyDiffer pair={pair} />
      <CompareCars pair={pair} busy={busy} onOpen={onOpen} />
      <div className="flex flex-wrap gap-2.5">
        <DetailsDialog title={`${first} and ${second}`}>
          <HowTheyDiffer pair={pair} />
          <div>
            <div className="pb-5">
              <CompareCars pair={pair} hasSideTitles />
            </div>
            <CompareRows pair={pair} />
          </div>
          <CompareQuestions pair={pair} />
          <CompareLimits pair={pair} />
        </DetailsDialog>
        <button type="button" disabled={busy} onClick={onChange} className={CHIP_CLASS}>
          <CompareIcon />
          Change a car
        </button>
      </div>
      {hint}
      <CompareLimits pair={pair} />
    </article>
  );
}
