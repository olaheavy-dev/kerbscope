import { type ComponentType, useRef, useState } from "react";

import { CARD_CLASS, CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/cardClasses";
import { TourPicture } from "@/components/chat/TourPictures";
import {
  ChevronDownIcon,
  CloseIcon,
  CompareIcon,
  PlateIcon,
  RecordIcon,
  ScalesIcon,
  WrenchIcon,
} from "@/components/Icons";
import { IconTile } from "@/components/IconTile";
import { TOUR_NAME, TOUR_STEPS, type TourStepId } from "@/lib/help/tour";

const ICON: Record<TourStepId, ComponentType<{ className?: string }>> = {
  check: PlateIcon,
  card: RecordIcon,
  quote: WrenchIcon,
  rights: ScalesIcon,
  compare: CompareIcon,
};

const LAST = TOUR_STEPS.length - 1;
const stepOf = (at: number) => `Step ${at + 1} of ${TOUR_STEPS.length}`;

/**
 * What Kerbscope can do, one step at a time. It asks nothing of the server, keeps nothing, and never opens by itself.
 * It stays in the conversation at its step, so a person can try a step and come back.
 */
export function TourCard({
  hasCar,
  busy,
  onOpen,
  onClose,
}: {
  hasCar: boolean;
  busy: boolean;
  onOpen: (step: TourStepId) => void;
  onClose: () => void;
}) {
  const [at, setAt] = useState(0);
  const [hasMoved, setHasMoved] = useState(false);
  const wordsRef = useRef<HTMLDivElement>(null);
  const step = TOUR_STEPS[at]!;
  const asksForPlate = step.id === "check" || (step.id === "card" && !hasCar);
  const Icon = asksForPlate ? PlateIcon : ICON[step.id];

  function goTo(next: number) {
    setAt(next);
    setHasMoved(true);
    // The button that was pressed goes at each end of the tour, so the keyboard goes on from the words.
    if (next === 0 || next === LAST) wordsRef.current?.focus({ preventScroll: true });
  }

  return (
    <article aria-label={TOUR_NAME} className={`${CARD_CLASS} @container`}>
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] @2xl:gap-6">
        <TourPicture at={at} />
        <div className="flex min-w-0 flex-col justify-center gap-3">
          <div className="-my-1 flex flex-wrap items-center justify-between gap-x-3">
            <p className="text-text-secondary text-sm font-semibold">{stepOf(at)}</p>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the tour"
              className="hover:bg-surface-hover -mr-3 inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-3 text-sm font-semibold"
            >
              Close
              <CloseIcon />
            </button>
          </div>
          {/* Every step takes its place, and one of them shows. So the buttons below never move under a finger. */}
          <div ref={wordsRef} tabIndex={-1} className="grid outline-none">
            {TOUR_STEPS.map(({ id, title, text }, index) => (
              <div
                key={id}
                aria-hidden={index !== at}
                className={`col-start-1 row-start-1 flex flex-col gap-2.5 ${index === at ? "" : "invisible"}`}
              >
                <div className="flex items-center gap-3">
                  <IconTile Icon={ICON[id]} size="small" />
                  <h2 className="text-text-primary min-w-0 text-xl leading-tight font-bold sm:text-2xl">
                    {title}
                  </h2>
                </div>
                <p className="text-text-primary text-base leading-relaxed text-pretty">{text}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => onOpen(step.id)}
              className={`${MAIN_CHIP_CLASS} justify-center max-sm:w-full forced-colors:border`}
            >
              <Icon />
              {(hasCar && step.openWithCar) || step.open}
            </button>
            <div className="flex grow flex-wrap justify-between gap-2.5 sm:justify-end">
              <button
                type="button"
                disabled={at === 0}
                onClick={() => goTo(at - 1)}
                className={`${CHIP_CLASS} ${at === 0 ? "invisible" : ""}`}
              >
                <ChevronDownIcon className="h-4 w-4 shrink-0 rotate-90" />
                Back
              </button>
              <button
                type="button"
                disabled={at === LAST}
                onClick={() => goTo(at + 1)}
                className={`${CHIP_CLASS} ${at === LAST ? "invisible" : ""}`}
              >
                Next
                <ChevronDownIcon className="h-4 w-4 shrink-0 -rotate-90" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">
        {hasMoved ? `${stepOf(at)}. ${step.title}. ${step.text}` : ""}
      </p>
    </article>
  );
}
