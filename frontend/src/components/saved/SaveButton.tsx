"use client";

import { type RefObject, useEffect, useEffectEvent, useId, useLayoutEffect, useRef } from "react";

import { CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/cardClasses";
import { BookmarkIcon } from "@/components/Icons";
import type { SaveWork } from "@/components/saved/useSaving";
import { leaveToSignIn } from "@/lib/saved/comeBack";
import { openMyCars } from "@/lib/saved/myCars";
import { SAVE } from "@/lib/saved/words";
import { SIGN_IN_PAGE } from "@/lib/signIn/paths";

const VIEW_CLASS =
  "text-text-link inline-flex min-h-11 cursor-pointer items-center rounded-md px-1 text-sm font-semibold underline underline-offset-4";

/** Opens My cars, and the focus comes back here. */
export function ViewButton({
  label,
  className,
  ref,
}: {
  label: string;
  className: string;
  ref?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="dialog"
      onClick={({ currentTarget }) => openMyCars(currentTarget)}
      className={className}
    >
      {label}
    </button>
  );
}

type SaveProps = {
  isSaved: boolean;
  work?: SaveWork;
  onSave: () => void;
  /** The person goes to the sign-in page now. Gives back the attempt of the chat that waits. */
  onSignIn: () => string | undefined;
  /** Closes the box about signing in. */
  onClose: () => void;
};

/** Is there no room for all of it between what stays at the top and the question box at the bottom? */
function isTooHigh(box: HTMLElement) {
  const { scrollMarginTop, scrollMarginBottom } = getComputedStyle(box);
  const room = innerHeight - parseFloat(scrollMarginTop) - parseFloat(scrollMarginBottom);
  return box.offsetHeight > room;
}

/** "Save", then "Saved". Without a sign-in, a press opens a small box with the way to the sign-in page. */
function SaveButton({
  what,
  subject,
  isSaved,
  work,
  onSave,
  onSignIn,
  onClose,
}: SaveProps & {
  what: "car" | "conversation";
  /** For the button's name, when the page can have more than one. */
  subject?: string;
}) {
  const id = useId();
  const wholeRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLSpanElement>(null);
  const asks = work?.kind === "asks";
  const isSaving = work?.kind === "saving";
  const words = isSaving ? SAVE.saving : isSaved ? SAVE.saved : SAVE[what];

  const close = useEffectEvent(onClose);
  useEffect(() => {
    if (!asks) return;
    boxRef.current?.focus({ preventScroll: true });
    // With large text on a small phone it is higher than the room above the question box. Then its title comes first.
    boxRef.current?.scrollIntoView?.({ block: isTooHigh(boxRef.current) ? "start" : "nearest" });
    const onPress = ({ target }: PointerEvent) => {
      if (!wholeRef.current?.contains(target as Node)) close();
    };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [asks]);

  return (
    <span
      ref={wholeRef}
      className={`relative ${what === "car" ? "ml-auto" : ""}`}
      onKeyDown={({ key }) => {
        if (key !== "Escape" || !asks) return;
        onClose();
        buttonRef.current?.focus();
      }}
      onBlur={({ relatedTarget, currentTarget }) => {
        if (asks && relatedTarget && !currentTarget.contains(relatedTarget)) onClose();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={subject ? `${words}, ${subject}` : undefined}
        aria-expanded={asks || undefined}
        aria-controls={asks ? id : undefined}
        // Not `disabled`, which would take the focus away from the button.
        aria-disabled={isSaving || undefined}
        onClick={() => (asks ? onClose() : onSave())}
        className={`${CHIP_CLASS} aria-disabled:cursor-wait ${isSaved && !isSaving ? "!border-accent-primary !bg-accent-soft !text-accent-primary" : ""}`}
      >
        <BookmarkIcon
          isFull={isSaved && !isSaving}
          className={`h-4.5 w-4.5 shrink-0 ${isSaved ? "" : "text-accent-primary"}`}
        />
        {words}
      </button>
      {asks ? (
        <span
          ref={boxRef}
          id={id}
          tabIndex={-1}
          role="group"
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-line`}
          className={`border-border-secondary bg-bg-secondary absolute z-30 flex w-[min(17rem,calc(100vw-64px))] scroll-mt-20 scroll-mb-(--bar-room) flex-col gap-3 rounded-lg border p-[min(1rem,5vw)] text-left shadow-lg outline-none ${what === "car" ? "top-full right-0 mt-2" : "bottom-full left-0 mb-2"}`}
        >
          <span>
            <strong id={`${id}-title`} className="text-text-primary block text-base font-bold">
              {SAVE.signIn[what]}
            </strong>
            <span
              id={`${id}-line`}
              className="text-text-secondary mt-1 block text-base leading-snug font-normal text-pretty"
            >
              {SAVE.signIn.line}
            </span>
          </span>
          {/* The browser loads this page itself (SignInLink.tsx). It has no address to return to, because "/" is where
              the chat is, and a number plate must not be in one. */}
          <a
            href={SIGN_IN_PAGE}
            onClick={(event) => leaveToSignIn(event, onSignIn)}
            className={`${MAIN_CHIP_CLASS} justify-center`}
          >
            {SAVE.signIn.button}
          </a>
        </span>
      ) : null}
    </span>
  );
}

function Problem({ work, className = "" }: { work?: SaveWork; className?: string }) {
  if (work?.kind !== "failed") return null;
  return (
    <span className={`flex flex-wrap items-center gap-x-3 text-base font-normal ${className}`}>
      <span role="alert" className="text-status-danger">
        {work.words}
      </span>
      {work.isFull ? <ViewButton label={SAVE.viewInMyCars} className={VIEW_CLASS} /> : null}
    </span>
  );
}

/** Beside the plate on the card of a car. */
export function SaveCar({ plate, ...save }: SaveProps & { plate: string }) {
  return (
    <>
      <SaveButton what="car" subject={plate} {...save} />
      <Problem work={save.work} className="order-1 basis-full" />
    </>
  );
}

/** Under the newest answer. `note` names what cannot be saved, so that nobody thinks that everything is. */
export function SaveConversation({ note, ...save }: SaveProps & { note: string | null }) {
  const viewRef = useRef<HTMLButtonElement>(null);
  /** The person pressed the button with the keyboard still on it. */
  const hadFocusRef = useRef(false);
  const isDone = save.isSaved && !save.work;
  // The button is gone once all is saved, so the keyboard goes on at "View in My cars".
  useLayoutEffect(() => {
    if (isDone && hadFocusRef.current && document.activeElement === document.body)
      viewRef.current?.focus({ preventScroll: true });
    hadFocusRef.current = false;
  }, [isDone]);
  return (
    <div
      data-testid="save-conversation"
      onFocus={() => (hadFocusRef.current = true)}
      onBlur={({ relatedTarget }) => {
        if (relatedTarget) hadFocusRef.current = false;
      }}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {isDone ? (
          <>
            <span className="text-accent-primary inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
              <BookmarkIcon isFull className="h-4.5 w-4.5 shrink-0" />
              <span>{SAVE.saved}</span>
            </span>
            <ViewButton ref={viewRef} label={SAVE.viewInMyCars} className={VIEW_CLASS} />
          </>
        ) : (
          <SaveButton what="conversation" {...save} />
        )}
      </div>
      <Problem work={save.work} />
      {note ? <p className="text-text-secondary text-sm leading-relaxed">{note}</p> : null}
    </div>
  );
}
