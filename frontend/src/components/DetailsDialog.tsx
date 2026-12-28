"use client";

import Link from "next/link";
import {
  type ComponentType,
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { ExpandIcon } from "@/components/Icons";
import { CHIP_CLASS, MAIN_CHIP_CLASS } from "@/components/chat/ChatCards";

/** Closes the window for a new page, and leaves its step in the history for that page to take. */
const LeaveContext = createContext(() => {});

/** A link inside the window to another page of this site. One press of Back then returns to the chat. */
export function LeaveLink({
  href,
  className,
  prefetch,
  children,
}: {
  href: string;
  className: string;
  /** False for an address that holds a number plate, so it is asked for only on a press. */
  prefetch?: false;
  children: ReactNode;
}) {
  const leave = useContext(LeaveContext);
  return (
    // "replace" takes the window's own step.
    <Link href={href} replace prefetch={prefetch} className={className} onNavigate={leave}>
      {children}
    </Link>
  );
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
  title: string;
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
export type OpenWindow = (event: MouseEvent<HTMLButtonElement>, part?: string) => void;

const Trigger = ({ render, open }: { render: (open: OpenWindow) => ReactNode; open: OpenWindow }) =>
  render(open);

/**
 * A large window over the chat, which stays where it was. The close button,
 * Esc, a press beside the window and the Back button all close it. The browser's own dialog keeps the focus
 * inside, and gives it back to the button.
 *
 * Do not take this away from the page while it is open: its step in the history would stay, and one press of
 * Back would do nothing.
 */
export function LargeWindow({
  title,
  trigger,
  notice,
  keepsContent = false,
  onClosed,
  children,
}: {
  title: string;
  /** What the card shows, with a button or more that opens the window. */
  trigger: (open: OpenWindow) => ReactNode;
  /** Stays visible when the contents scroll. */
  notice?: string;
  /** For a form: what the person typed stays when the window closes. */
  keepsContent?: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  /**
   * The window has its own step in the browser's history, for the Back button. "leaving" means that we asked
   * the browser to take the step away, which it does a moment later.
   */
  const stepRef = useRef<"none" | "open" | "leaving">("none");
  /** Where the press began: a selection that ends beside the window must not close it. */
  const beganBesideRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (stepRef.current === "leaving") stepRef.current = "none";
    const onBack = () => {
      const wasOpen = stepRef.current === "open";
      stepRef.current = "none";
      if (wasOpen) dialogRef.current?.close();
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, []);

  function open(event: MouseEvent<HTMLButtonElement>, part?: string) {
    if (stepRef.current !== "none") return;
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
    // The address stays the same, so no number plate goes into it.
    window.history.pushState(null, "");
    stepRef.current = "open";
    setIsOpen(true);
  }

  /** Takes the window's own step out of the history. */
  function takeStepAway() {
    if (stepRef.current !== "open") return;
    stepRef.current = "leaving";
    window.history.back();
  }

  /**
   * The step goes first. The browser sends its close event a moment after the window is gone, and a press of
   * Back in that moment would use the step and leave the person here (#320).
   */
  function close() {
    takeStepAway();
    dialogRef.current?.close();
  }

  function leave() {
    stepRef.current = "none";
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
          takeStepAway();
        }}
        onCancel={({ target, currentTarget }) => {
          // Escape, or the Back gesture of a phone. The browser closes the window itself after this.
          // Nothing may prevent this event, or the window stays open without its step.
          if (target === currentTarget) takeStepAway();
        }}
        onPointerDown={({ target, currentTarget }) => {
          beganBesideRef.current = target === currentTarget;
        }}
        onClick={({ target, currentTarget }) => {
          // The content covers the whole window, so only a press beside it lands on the dialog itself.
          if (beganBesideRef.current && target === currentTarget) close();
        }}
        className="bg-bg-primary text-text-primary border-border-primary m-0 h-dvh max-h-none w-full max-w-none overflow-clip p-0 backdrop:bg-black/60 sm:m-auto sm:h-[calc(100dvh-3rem)] sm:w-[calc(100%-3rem)] sm:max-w-6xl sm:rounded-lg sm:border"
      >
        <div className="flex h-full flex-col">
          <div className="border-border-primary bg-bg-tertiary flex items-center justify-between gap-4 border-b py-1.5 pr-2 pl-4 sm:pl-7">
            <h2 id={`${id}-title`} className="min-w-0 text-lg leading-tight font-bold break-words">
              {title}
            </h2>
            <button
              type="button"
              onClick={close}
              className="hover:bg-surface-hover inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-3 text-base font-semibold"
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
            // "relative" keeps hidden text for screen readers inside, or the whole window could scroll away from its bar.
            className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain -outline-offset-2"
          >
            <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-7">
              <LeaveContext value={leave}>{keepsContent || isOpen ? children : null}</LeaveContext>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

const CloseIcon = ({ className }: { className: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    aria-hidden="true"
    className={className}
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
