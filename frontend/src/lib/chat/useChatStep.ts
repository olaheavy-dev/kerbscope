import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// The chat takes the place of the home page, and has a step of its own in the history, so that Back shows the
// home page and Forward the same conversation (#526). Next.js ties pushState to its router:
// node_modules/next/dist/docs/app/getting-started/linking-and-navigating.md, "window.history.pushState".
// The steps hold a yes or no mark and nothing else: no number plate, question or answer.

export const CHAT_ADDRESS = "/chat";

type Marks = {
  kerbscopeHome?: boolean;
  kerbscopeChat?: boolean;
  /** The step of an open window (DetailsDialog.tsx). */
  kerbscopeWindow?: number;
} | null;
const marks = () => window.history.state as Marks;

/** Marks the home step that is shown now, and adds the chat's step after it. */
function addStep() {
  if (window.location.pathname === CHAT_ADDRESS) return;
  window.history.replaceState({ ...marks(), kerbscopeHome: true }, "");
  window.history.pushState({ kerbscopeChat: true }, "", CHAT_ADDRESS);
}

/** A step back is asked for, and the browser has not taken it yet. */
let isLeaving = false;

/** Leaves the chat's address when there is no conversation: after "Start again", a reload or Forward. */
function leaveChatAddress() {
  if (window.location.pathname !== CHAT_ADDRESS || isLeaving) return;
  if (marks()?.kerbscopeWindow) {
    // A window's step is on top after a reload. It goes first.
    window.addEventListener("popstate", leaveChatAddress, { once: true });
    return;
  }
  if (!marks()?.kerbscopeChat) {
    window.history.replaceState(null, "", "/");
    return;
  }
  // Our home step is below this one, so a new one here would make Back seem to do nothing.
  isLeaving = true;
  window.addEventListener(
    "popstate",
    () => {
      isLeaving = false;
      // The browser puts back the old scroll position, and a new start is at the top.
      requestAnimationFrame(() => window.scrollTo?.(0, 0));
    },
    { once: true },
  );
  window.history.back();
}

/**
 * `isAway` is true when the person went back to the home page and the conversation waits for them.
 * `show` returns to it, for something that the person asks for there.
 */
export function useChatStep(hasChat: boolean) {
  const path = usePathname();
  const [seen, setSeen] = useState({ path, isAway: false });
  if (seen.path !== path) {
    // Only Back and Forward reach a step with the mark. A link to "/" shows the chat, as before.
    setSeen({ path, isAway: path === "/" && marks()?.kerbscopeHome === true });
  } else if (!hasChat && seen.isAway) {
    setSeen({ path, isAway: false });
  }
  const isAway = hasChat && seen.isAway;

  const hadChat = useRef(hasChat);
  useLayoutEffect(() => {
    if (hadChat.current === hasChat) return;
    hadChat.current = hasChat;
    if (hasChat) addStep();
  }, [hasChat]);

  useEffect(() => {
    if (!hasChat) leaveChatAddress();
  }, [hasChat, path]);

  // A link from another page came to "/" while there is a conversation, so the address says so.
  useEffect(() => {
    if (hasChat && !isAway && path === "/" && window.location.pathname === "/")
      window.history.replaceState(null, "", CHAT_ADDRESS);
  }, [hasChat, isAway, path]);

  function show() {
    if (!hasChat) return;
    addStep();
    setSeen((now) => ({ ...now, isAway: false }));
  }

  return { isAway, show };
}
