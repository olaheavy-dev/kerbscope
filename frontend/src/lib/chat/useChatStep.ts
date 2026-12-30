import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// The chat takes the place of the home page, and has a step of its own in the history (#526). The address is
// the view: "/" shows the home page, and "/chat" the conversation. Next.js ties pushState to its router:
// node_modules/next/dist/docs/app/getting-started/linking-and-navigating.md, "window.history.pushState".
// The step holds a yes or no mark and nothing else: no number plate, question or answer.

export const CHAT_ADDRESS = "/chat";

type Marks = {
  /** Our home step is below this one. */
  kerbscopeChat?: boolean;
  /** The step of an open window (DetailsDialog.tsx). */
  kerbscopeWindow?: number;
} | null;
const marks = () => window.history.state as Marks;

/** A step back is asked for, and the browser has not taken it yet. */
let isLeaving = false;
/** A conversation began before the browser took that step. Its own step comes after. */
let stepWaits = false;

/** Adds the chat's step after the home step that is shown now. */
function addStep() {
  // As for a window's step (DetailsDialog.tsx): a step that is added now would be left again.
  if (isLeaving) stepWaits = true;
  else if (window.location.pathname !== CHAT_ADDRESS)
    window.history.pushState({ kerbscopeChat: true }, "", CHAT_ADDRESS);
}

/**
 * A card that the address names (/#quote) opens on the step that named it, so no home step is added that the
 * person never saw: one Back returns to where they were. `isOverHome` is true when that step was added over
 * our own home page, as for an address that is typed there.
 */
export function nameChatStep(isOverHome: boolean) {
  if (window.location.pathname !== "/" || isLeaving) return;
  // Next.js adds its own marks to these, and tells the page of the new address.
  window.history.replaceState(isOverHome ? { kerbscopeChat: true } : null, "", CHAT_ADDRESS);
}

/** Goes from the chat's address to the home page: after "Start again", a reload, Forward or a link to "/". */
export function leaveChatAddress() {
  stepWaits = false;
  if (window.location.pathname !== CHAT_ADDRESS || isLeaving) return;
  if (marks()?.kerbscopeWindow) {
    // A window's step is on top after a reload. It goes first.
    window.addEventListener("popstate", leaveChatAddress, { once: true });
    return;
  }
  if (!marks()?.kerbscopeChat) {
    // The part after "#" can name a card to open (handoff.ts).
    window.history.replaceState(null, "", `/${window.location.hash}`);
    return;
  }
  // Our home step is below this one, so a new one here would make Back seem to do nothing.
  isLeaving = true;
  window.addEventListener(
    "popstate",
    () => {
      isLeaving = false;
      if (stepWaits) {
        stepWaits = false;
        addStep();
        return;
      }
      // The browser puts back the old scroll position, and a new start is at the top.
      requestAnimationFrame(() => window.scrollTo?.(0, 0));
    },
    { once: true },
  );
  window.history.back();
}

/**
 * `isAway` is true when the home page shows and the conversation waits, hidden.
 * `show` returns to it.
 */
export function useChatStep(hasChat: boolean) {
  const path = usePathname();
  const [seen, setSeen] = useState({ path, isAway: false });
  // Changes of the address decide, and not the address itself: Next.js tells of a new step a moment later.
  if (seen.path !== path) setSeen({ path, isAway: path === "/" });
  else if (!hasChat && seen.isAway) setSeen({ path, isAway: false });
  const isAway = hasChat && seen.isAway;

  // Back or Forward can come before Next.js has told of the step before it. Then the path that it gives never
  // changes, so the browser's own address decides here.
  useLayoutEffect(() => {
    const follow = () => {
      // Our own step back after "Start again" says nothing about where the person wants to be.
      if (isLeaving) return;
      const at = window.location.pathname;
      if (at === "/" || at === CHAT_ADDRESS) setSeen((now) => ({ ...now, isAway: at === "/" }));
    };
    window.addEventListener("popstate", follow);
    // A step that a page adds has no popstate, and Next.js draws only the last of two quick ones. Then its path
    // never changes, so the browser's own list of steps tells us, where it has one (the Navigation API). The
    // wait is needed: Next.js adds its steps at a moment when React takes no new state.
    const later = () => queueMicrotask(follow);
    // TypeScript's types do not have it yet, and older browsers do not have it at all.
    const { navigation } = window as { navigation?: EventTarget };
    navigation?.addEventListener("currententrychange", later);
    return () => {
      window.removeEventListener("popstate", follow);
      navigation?.removeEventListener("currententrychange", later);
    };
  }, []);

  const hadChat = useRef(hasChat);
  useLayoutEffect(() => {
    if (hadChat.current === hasChat) return;
    hadChat.current = hasChat;
    if (hasChat) addStep();
  }, [hasChat]);

  useEffect(() => {
    if (!hasChat) leaveChatAddress();
  }, [hasChat, path]);

  function show() {
    if (!hasChat) return;
    addStep();
    setSeen((now) => ({ ...now, isAway: false }));
  }

  return { isAway, show };
}
