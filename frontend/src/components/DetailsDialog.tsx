"use client";

import {
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { CloseIcon, ExpandIcon } from "@/components/Icons";
import { CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/ChatCards";

/**
 * Each open window has its own step in the browser's history, for the Back button. A step has a number,
 * higher than every earlier one, also after a reload. The windows that are open are listed here, the one on
 * top last. The one rule: the browser never rests on a step whose window is not open.
 */
type OpenStep = { number: number; shut: () => void; isPushed: boolean };
let openSteps: OpenStep[] = [];
let lastStep = 0;
/** We asked the browser to go back, which it does a moment later. A new step has to wait until it has. */
let isGoingBack = false;

const stepOf = (state: { kerbscopeWindow?: number } | null) => state?.kerbscopeWindow ?? 0;

/** Leaves a step that has no window: after a close, Forward or a reload. */
export function leaveUnusedStep() {
  const step = stepOf(window.history.state);
  if (isGoingBack || step === 0 || openSteps.some(({ number }) => number === step)) return;
  isGoingBack = true;
  window.history.back();
}

/** The address stays the same, so no number plate goes into it. */
function pushStep(step: OpenStep) {
  window.history.pushState({ kerbscopeWindow: step.number }, "");
  step.isPushed = true;
}

function onPopState({ state }: PopStateEvent) {
  isGoingBack = false;
  // The windows above the step that the browser is on now close, the one on top first.
  const above = openSteps
    .filter(({ isPushed, number }) => isPushed && number > stepOf(state))
    .reverse();
  openSteps = openSteps.filter((step) => !above.includes(step));
  above.forEach(({ shut }) => shut());
  leaveUnusedStep();
  if (!isGoingBack) openSteps.filter(({ isPushed }) => !isPushed).forEach(pushStep);
}

/** Takes a window off the list, and its step out of the history. */
function takeStepAway(step: OpenStep | null) {
  if (!step || !openSteps.includes(step)) return;
  openSteps = openSteps.filter((each) => each !== step);
  leaveUnusedStep();
}

/**
 * Runs when the browser has left the steps of the windows that just closed. For work that goes on in the chat, which
 * adds a step of its own: a step back that is still to come would take that one away.
 */
export function afterWindows(run: () => void) {
  if (!isGoingBack) {
    run();
    return;
  }
  window.addEventListener("popstate", () => afterWindows(run), { once: true });
}

/** From the back/forward cache, a step back that was asked for may never report. */
function onPageShow({ persisted }: PageTransitionEvent) {
  if (!persisted) return;
  isGoingBack = false;
  leaveUnusedStep();
  if (!isGoingBack) openSteps.filter(({ isPushed }) => !isPushed).forEach(pushStep);
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", onPopState);
  window.addEventListener("pageshow", onPageShow);
  // A reload keeps the history, and the page comes back with no window, often with no card to hold one.
  leaveUnusedStep();
}

/** "View details" on a chat card, with one button. */
export function DetailsDialog({
  title,
  count,
  label = "View details",
  Icon = ExpandIcon,
  isQuiet = false,
  notice,
  children,
}: {
  title: ReactNode;
  /** How many things the window lists. The button says it: "View details (5)". */
  count?: number;
  /** For a card with a second window. */
  label?: string;
  Icon?: ComponentType;
  /** For a card whose main button is another one. */
  isQuiet?: boolean;
  notice?: string;
  children: ReactNode;
}) {
  return (
    <LargeWindow
      title={title}
      notice={notice}
      trigger={(open) => (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={(event) => open(event)}
          className={isQuiet ? CHIP_CLASS : MAIN_CHIP_CLASS}
        >
          <Icon />
          {label}
          {count ? ` (${count})` : ""}
        </button>
      )}
    >
      {children}
    </LargeWindow>
  );
}

/** Opens the window, at the heading with this `data-part` when one is given. */
export type OpenWindow = (event: { currentTarget: HTMLElement }, part?: string) => void;

const CloseWindow = createContext(() => {});
/** Closes the large window that this stands in, for a button whose work goes on in the chat. */
export const useCloseWindow = () => useContext(CloseWindow);

const Trigger = ({ render, open }: { render: (open: OpenWindow) => ReactNode; open: OpenWindow }) =>
  render(open);

/**
 * A large window over the chat, which stays where it was. The close button,
 * Esc, a press beside the window and the Back button all close it. The browser's own dialog keeps the focus
 * inside, and gives it back to the button.
 *
 * It closes when its page is hidden or taken away, and its step goes with it.
 */
export function LargeWindow({
  title,
  trigger,
  notice,
  keepsContent = false,
  startsAtTop = keepsContent,
  onClosed,
  children,
}: {
  title: ReactNode;
  /** What the card shows, with a button or more that opens the window. */
  trigger: (open: OpenWindow) => ReactNode;
  /** Stays visible when the contents scroll. */
  notice?: string;
  /** For a form: what the person typed stays when the window closes. */
  keepsContent?: boolean;
  /** For content that comes later or changes: the window keeps its place while it grows. */
  startsAtTop?: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const stepRef = useRef<OpenStep | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  /** Where the press began: a selection that ends beside the window must not close it. */
  const beganBesideRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  // Next.js hides the page that a person leaves and keeps it, with any open window:
  // node_modules/next/dist/docs/app/guides/preserving-ui-state.md, "Dialog and initialization logic".
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      openSteps = openSteps.filter((step) => step !== stepRef.current);
      dialog?.close();
      setIsOpen(false);
      // After this update of the page. A link press adds the new page's step during it, and a step back asked
      // for before that would undo the press. By then there is no window's step to leave.
      queueMicrotask(leaveUnusedStep);
    };
  }, []);

  function open(event: { currentTarget: HTMLElement }, part?: string) {
    if (dialogRef.current?.open) return;
    // Safari does not focus a clicked button. Give the dialog a return point.
    event.currentTarget.focus({ preventScroll: true });
    dialogRef.current?.showModal();
    if (keepsContent) {
      const heading = part
        ? dialogRef.current?.querySelector<HTMLElement>(`[data-part="${part}"]`)
        : null;
      if (heading) {
        heading.focus({ preventScroll: true });
        heading.scrollIntoView?.({ block: "start" });
      } else if (scrollerRef.current) {
        scrollerRef.current.scrollTop = 0;
      }
    }
    lastStep = Math.max(lastStep + 1, Date.now());
    stepRef.current = {
      number: lastStep,
      shut: () => dialogRef.current?.close(),
      isPushed: false,
    };
    openSteps.push(stepRef.current);
    if (!isGoingBack) pushStep(stepRef.current);
    setIsOpen(true);
  }

  /**
   * The step goes first. The browser sends its close event a moment after the window is gone, and a press of
   * Back in that moment would use the step and leave the person here (#320).
   */
  function close() {
    takeStepAway(stepRef.current);
    dialogRef.current?.close();
  }

  return (
    <>
      <Trigger render={trigger} open={open} />
      <dialog
        ref={dialogRef}
        aria-labelledby={`${id}-title`}
        onClose={({ currentTarget }) => {
          // The event of an earlier close can arrive after the window opened again.
          if (currentTarget.open) return;
          setIsOpen(false);
          onClosed?.();
          // For a browser that closes the window without asking first.
          takeStepAway(stepRef.current);
        }}
        onCancel={({ target, currentTarget }) => {
          // Escape, or the Back gesture of a phone. The browser closes the window itself after this.
          // Nothing may prevent this event, or the window stays open without its step.
          if (target === currentTarget) takeStepAway(stepRef.current);
        }}
        onPointerDown={({ target, currentTarget }) => {
          beganBesideRef.current = target === currentTarget;
        }}
        onClick={({ target, currentTarget }) => {
          // The content covers the whole window, so only a press beside it lands on the dialog itself.
          if (beganBesideRef.current && target === currentTarget) close();
        }}
        // A centred window moves everything in it when its content grows. A window with a form starts at the top,
        // so a note or an answer only adds to its lower end (#517).
        className={`bg-bg-primary text-text-primary border-border-primary m-0 max-h-none w-full max-w-none overflow-clip p-0 backdrop:bg-black/60 max-sm:h-dvh sm:max-h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:max-w-6xl sm:rounded-lg sm:border ${startsAtTop ? "sm:mx-auto sm:mt-6 sm:mb-auto" : "sm:m-auto"}`}
      >
        <div className="flex flex-col max-sm:h-full sm:max-h-[calc(100dvh-3rem)]">
          <div className="border-border-primary bg-bg-tertiary flex flex-wrap items-center gap-x-4 border-b py-1.5 pr-2 pl-4 sm:pl-6">
            {/* It starts as wide as its longest word. With no room for that, Close goes to a line below. */}
            <h2
              id={`${id}-title`}
              className="min-w-0 grow basis-[min-content] text-lg leading-tight font-bold text-balance break-words"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={close}
              className="hover:bg-surface-hover ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-base font-semibold"
            >
              Close
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>
          {notice && (
            <p className="border-border-primary bg-bg-secondary text-text-secondary border-b px-2 py-2 text-center text-sm font-medium">
              {notice}
            </p>
          )}
          {/* A keyboard has to reach this to scroll it. */}
          <div
            ref={scrollerRef}
            data-scroller
            tabIndex={0}
            role="region"
            aria-label="Details"
            // No bar lies over a window, so a field that is clear already does not move when it gets the focus.
            // "relative" keeps hidden text for screen readers inside, or the whole window could scroll away from its bar.
            className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain -outline-offset-2 [--bar-room:1rem]"
          >
            <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
              <CloseWindow value={close}>{keepsContent || isOpen ? children : null}</CloseWindow>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}
