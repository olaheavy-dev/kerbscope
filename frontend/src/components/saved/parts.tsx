"use client";

import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/cardClasses";
import { coatFor } from "@/components/car3d/paint";
import { OutlinePicture } from "@/components/BeamPictures";
import { ErrorBox, LimitBox } from "@/components/ErrorBox";
import {
  BinIcon,
  CalendarCheckIcon,
  ChatIcon,
  ClockIcon,
  RetryIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "@/components/Icons";
import { PaintedCar } from "@/components/PaintedCar";
import type { SavedCard } from "@/lib/saved/cards";
import { DELETE, MY_CARS, savedAnswers } from "@/lib/saved/words";
import { SIGN_IN_PAGE } from "@/lib/signIn/paths";
import type { Failure } from "@/lib/vehicles/auditClient";
import { ANSWER_ICON_CLASS } from "@/lib/vehicles/buyerAnswer";
import { limitOf } from "@/lib/vehicles/limits";
import { resolveVehicleVisual } from "@/lib/vehicles/vehicleAssets";

// What the list of saved cars and an opened car share.

/** What a window shows in place of what it could not load. */
export type LoadProblem = { kind: "signed-out" } | { kind: "refused"; words: string };

/** The saved car in its colour and body shape. It says nothing, because the plate and the name stand beside it. */
export function SavedPicture({ card, className }: { card: SavedCard; className: string }) {
  // As high as a picture, so that the plates of two cards stand in one line.
  if (!card.picture) return <OutlinePicture className={`aspect-video ${className}`} />;
  const { make, model, archetype, colour } = card.picture;
  const visual = resolveVehicleVisual(make, model, archetype);
  return (
    <PaintedCar
      picture={visual.image}
      paintArea={visual.paintArea.src}
      coat={coatFor(colour, visual.archetype)}
      alt=""
      loading="eager"
      sizes="18rem"
      className={className}
    />
  );
}

/** Our answer on the day of the check. */
export function SavedAnswerLine({ card }: { card: SavedCard }) {
  if (!card.answer)
    return (
      <p className="text-text-primary text-base leading-snug text-pretty">
        {card.isSavedCar ? MY_CARS.noAnswerKept : MY_CARS.notSavedYet}
      </p>
    );
  const { tone, headline } = card.answer;
  const Icon = tone === "clear" ? ShieldCheckIcon : ShieldAlertIcon;
  return (
    <p className="text-text-primary flex gap-2 text-base leading-snug font-bold">
      <span data-testid="saved-tone" data-tone={tone}>
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${ANSWER_ICON_CLASS[tone]}`} />
      </span>
      <span className="min-w-0 text-pretty break-words">{headline}</span>
    </p>
  );
}

/** The MOT, the day of the check and the number of answers. */
export function SavedFacts({ card }: { card: SavedCard }) {
  const facts = [
    card.mot && { Icon: CalendarCheckIcon, text: card.mot.text, isWarning: card.mot.hasEnded },
    card.checked && { Icon: ClockIcon, text: card.checked },
    card.answers > 0 && { Icon: ChatIcon, text: savedAnswers(card.answers) },
  ].filter((fact) => !!fact);
  return (
    <ul className="text-text-secondary flex flex-col gap-1.5 text-sm">
      {facts.map(({ Icon, text, isWarning }) => (
        <li
          key={text}
          className={`flex items-start gap-2 ${isWarning ? "text-status-warning font-semibold" : ""}`}
        >
          <Icon className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Asks before it deletes, in the place of what it is about. The focus goes to the question. */
export function ConfirmDelete({
  question,
  note,
  isBusy,
  problem,
  onDelete,
  onCancel,
  className = "",
}: {
  question: string;
  note?: string;
  isBusy: boolean;
  problem: string | null;
  onDelete: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="group"
      aria-label={question}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The key is for the question, and not for the window that it stands in.
        event.preventDefault();
        if (!isBusy) onCancel();
      }}
      className={`flex flex-col justify-between gap-4 outline-none ${className}`}
    >
      <div className="flex flex-col gap-1.5">
        <p className="text-text-primary text-base leading-snug font-bold text-pretty">{question}</p>
        <p className="text-text-secondary text-base leading-snug text-pretty">
          {note ? `${note} ` : ""}
          {DELETE.final}
        </p>
        <p role="alert" className="text-status-danger text-base leading-snug empty:hidden">
          {problem}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-disabled={isBusy || undefined}
          onClick={() => !isBusy && onDelete()}
          className="border-status-danger text-status-danger hover:bg-status-danger/10 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-bold aria-disabled:cursor-wait aria-disabled:opacity-60"
        >
          <BinIcon />
          {isBusy ? DELETE.busy : DELETE.button}
        </button>
        <button type="button" onClick={onCancel} disabled={isBusy} className={CHIP_CLASS}>
          {DELETE.cancel}
        </button>
      </div>
    </div>
  );
}

/** Signed out in another tab, a limit, or no answer. `focusRef` is for the focus after a second try. */
export function Problem({
  problem,
  failed,
  onRetry,
}: {
  problem: LoadProblem;
  failed: Failure;
  onRetry: () => void;
}) {
  if (problem.kind === "signed-out")
    return (
      <Centred>
        <div role="alert">
          <CentredTitle>{MY_CARS.signedOut.title}</CentredTitle>
          <CentredLine>{MY_CARS.signedOut.line}</CentredLine>
        </div>
        <a href={SIGN_IN_PAGE} className={`${MAIN_CHIP_CLASS} !min-h-12 !px-6 !text-base`}>
          {MY_CARS.signedOut.button}
        </a>
      </Centred>
    );
  const limit = limitOf(problem.words);
  return limit ? (
    <LimitBox limit={limit} onRetry={onRetry} />
  ) : (
    <ErrorBox failed={failed} onRetry={onRetry} />
  );
}

export const Centred = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col items-center gap-6 py-6 text-center sm:py-10">{children}</div>
);
export const CentredTitle = ({ children }: { children: ReactNode }) => (
  <h3 className="text-text-primary text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-3xl">
    {children}
  </h3>
);
export const CentredLine = ({ children }: { children: ReactNode }) => (
  <p className="text-text-secondary mx-auto mt-2 max-w-[42ch] text-base leading-relaxed text-balance sm:text-lg">
    {children}
  </p>
);

export function CheckAgainButton({ plate, onPress }: { plate: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={`${MY_CARS.checkAgain}, ${plate}`}
      className={`${CHIP_CLASS} !px-3.5`}
    >
      <span className="contents max-[359.98px]:hidden">
        <RetryIcon />
      </span>
      {MY_CARS.checkAgain}
    </button>
  );
}

/**
 * Moves the focus together with a change of the page. Call it beside the `setState` of that change: React then makes
 * both at once, so the new part is there and the old one is gone, however slow the page is.
 */
export function useFocusNext(): (move: () => void) => void {
  const [next, setNext] = useState<{ move: () => void } | null>(null);
  useLayoutEffect(() => next?.move(), [next]);
  return (move) => setNext({ move });
}

/** After something went away, the keyboard goes on from here and not from the top of the page. */
export function focusOn(ref: RefObject<HTMLElement | null>) {
  ref.current?.focus({ preventScroll: true });
}
