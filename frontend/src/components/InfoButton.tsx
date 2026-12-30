"use client";

import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { InfoIcon } from "@/components/Icons";

/** From the screen's edge, and from the words that the text explains. */
const EDGE = 12;
const GAP = 6;
/** Long enough that a mouse on its way to something else opens nothing, and that it can reach the text. */
const OPEN_AFTER = 120;
const CLOSE_AFTER = 300;

/** Next.js 16 runs from Safari 16.4, and Safari has the popover from version 17. */
const canPopOver = () => "showPopover" in HTMLElement.prototype;
const neverChanges = () => () => {};

/** The nearest part of the page that scrolls, or null for the page itself. */
const scrollerOf = (element: Element) => element.closest("[data-scroller]");

/**
 * Puts the text above or under the row that it explains, inside the screen. The row is the nearest
 * `data-explained` element, so that the text never covers those words.
 */
function place(button: HTMLElement, text: HTMLElement, opensUp: boolean) {
  const [bridge, tip, words] = text.children as unknown as HTMLElement[];
  const { clientWidth: screenWidth, clientHeight: screenHeight } = document.documentElement;
  const at = button.getBoundingClientRect();
  const row = (button.closest("[data-explained]") ?? button).getBoundingClientRect();
  const middle = at.left + at.width / 2;

  words!.style.maxHeight = "";
  const { offsetWidth: width, offsetHeight: height } = text;
  const above = row.top - GAP - EDGE;
  const below = screenHeight - row.bottom - GAP - EDGE;
  const isUp = opensUp ? above >= height || above > below : below < height && above > below;
  const shown = Math.min(height, Math.max(isUp ? above : below, 0));
  // With very large letters on a small phone, the text scrolls in its own box.
  if (shown < height) words!.style.maxHeight = `${shown - 2}px`;

  const left = Math.max(EDGE, Math.min(middle - width / 2, screenWidth - EDGE - width));
  const top = isUp ? row.top - GAP - shown : row.bottom + GAP;
  text.style.left = `${left}px`;
  text.style.top = `${top}px`;
  text.dataset.side = isUp ? "up" : "down";
  tip!.style.left = `${Math.max(10, Math.min(middle - left - 7, width - 24))}px`;
  // A mouse crosses this on its way from the button to the text. Without it, the text could close first.
  bridge!.style.left = `${at.left - left}px`;
  bridge!.style.width = `${at.width}px`;
  bridge!.style.height = `${Math.max(0, isUp ? at.top - top - shown : top - at.bottom)}px`;
}

/** The button is on the screen, and not scrolled out of its window. */
function isInSight(button: HTMLElement) {
  const { top, bottom } = button.getBoundingClientRect();
  const around = scrollerOf(button)?.getBoundingClientRect();
  return (
    bottom > Math.max(0, around?.top ?? 0) &&
    top < Math.min(document.documentElement.clientHeight, around?.bottom ?? Infinity)
  );
}

/**
 * A small button that explains a word or a rule. A mouse opens the text for as long as it is there. A press
 * keeps it open, until a second press, a press outside or Escape.
 *
 * Only for what a person can do without. The answer, a warning, a limit, a price, a date, a source, and what
 * somebody needs in order to fill in a field stay on the page (src/components/infoButtons.test.tsx). The finance
 * check is the one exception: its approved design has the sources of its words here.
 *
 * The text is the browser's own popover, so it lies over a large window too, and Escape or a press outside
 * closes it and not the window:
 * https://developer.mozilla.org/en-US/docs/Web/API/Popover_API. It is "auto" and not "hint", because Safari
 * has "hint" only from version 27.3. Our code gives it its place, because Safari has anchors only from 26.
 *
 * In a browser without the popover, a press opens and closes the text in the page, under its line. So the line
 * has to wrap. A mouse opens nothing there, because the page would move under it.
 */
export function InfoButton({
  about,
  opensUp = false,
  className = "",
  children,
}: {
  /** The name of the button. It says what it explains: "About dealers". */
  about: string;
  /** For a button with something important under it. */
  opensUp?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  /** The person pressed the button, so the text does not go when the mouse does. */
  const isKept = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const isPopover = useSyncExternalStore(neverChanges, canPopOver, () => true);

  function show() {
    if (!isPopover) {
      setIsOpen(true);
      return;
    }
    textRef.current?.showPopover();
    if (buttonRef.current && textRef.current) place(buttonRef.current, textRef.current, opensUp);
  }

  function hide() {
    if (isPopover) textRef.current?.hidePopover();
    else setIsOpen(false);
  }

  useEffect(() => {
    if (!isOpen || isPopover) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const dialog = document.querySelector("dialog[open]");
      if (dialog && !dialog.contains(buttonRef.current)) return;
      // This press closes the text, and not the window around it.
      event.preventDefault();
      setIsOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isPopover]);

  useEffect(() => {
    if (!isOpen || !isPopover) return;
    const text = textRef.current;
    const onMove = (event: Event) => {
      if (!buttonRef.current || !text) return;
      if (event.target instanceof Node && text.contains(event.target)) return;
      if (isInSight(buttonRef.current)) place(buttonRef.current, text, opensUp);
      else text.hidePopover();
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [isOpen, isPopover, opensUp]);

  // Also when Next.js hides the page and keeps it.
  useEffect(() => {
    const text = textRef.current;
    return () => {
      window.clearTimeout(timer.current);
      if (canPopOver()) text?.hidePopover();
      else setIsOpen(false);
    };
  }, []);

  function onPointerEnter({ pointerType, target }: PointerEvent) {
    if (pointerType === "touch" || !isPopover) return;
    window.clearTimeout(timer.current);
    if (!isOpen && buttonRef.current?.contains(target as Node)) {
      timer.current = window.setTimeout(show, OPEN_AFTER);
    }
  }

  function onPointerLeave({ pointerType }: PointerEvent) {
    if (pointerType === "touch" || !isPopover) return;
    window.clearTimeout(timer.current);
    if (isKept.current) return;
    timer.current = window.setTimeout(hide, CLOSE_AFTER);
  }

  return (
    <div
      // Without a box of its own, the text can take a whole line of the row around it.
      className={isPopover ? "inline-flex shrink-0" : "contents"}
      onBlur={({ relatedTarget, currentTarget }) => {
        // A press on the text gives the focus to the window around both, and then the text stays.
        if (!isPopover || !relatedTarget || relatedTarget.contains(currentTarget)) return;
        if (!currentTarget.contains(relatedTarget)) hide();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={about}
        aria-expanded={isOpen}
        aria-describedby={id}
        // The browser then knows that a press on the button is not a press outside the text.
        popoverTarget={id}
        onClick={(event) => {
          event.preventDefault();
          window.clearTimeout(timer.current);
          if (isOpen && (isKept.current || !isPopover)) {
            hide();
            return;
          }
          if (!isOpen) show();
          isKept.current = isPopover;
        }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className={`text-text-secondary hover:bg-surface-hover hover:text-text-primary aria-expanded:bg-accent-soft aria-expanded:text-accent-primary grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center rounded-full transition-colors ${className}`}
      >
        <InfoIcon className="h-5 w-5" />
      </button>
      <div
        ref={textRef}
        id={id}
        popover={isPopover ? "auto" : undefined}
        hidden={!isPopover && !isOpen}
        onBeforeToggle={({ newState }) => {
          if (newState === "closed") isKept.current = false;
          setIsOpen(newState === "open");
        }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className={`border-border-secondary bg-bg-secondary text-text-primary rounded-md border text-left text-[0.9375rem] leading-normal font-normal ${isPopover ? "group/info fixed inset-auto m-0 w-[min(18.5rem,calc(100vw-1.5rem))] overflow-visible shadow-lg transition-opacity duration-150 starting:opacity-0" : "mb-2 basis-full"}`}
      >
        {isPopover ? (
          <>
            <span
              aria-hidden="true"
              className="absolute bottom-full group-data-[side=up]/info:top-full group-data-[side=up]/info:bottom-auto"
            />
            <span
              aria-hidden="true"
              className="border-border-secondary bg-bg-secondary absolute -top-[7px] h-3 w-3 rotate-45 border-t border-l group-data-[side=up]/info:top-auto group-data-[side=up]/info:-bottom-[7px] group-data-[side=up]/info:rotate-225"
            />
          </>
        ) : null}
        <span className="block overflow-y-auto px-3.5 py-3 break-words">{children}</span>
      </div>
    </div>
  );
}
