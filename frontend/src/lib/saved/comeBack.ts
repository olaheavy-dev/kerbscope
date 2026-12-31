// The chat that waits while a person signs in (#586). It is in this tab's own storage, never in an address, because it
// holds a number plate. It belongs to one attempt to sign in: an id that goes with the request for a link or for Google,
// and comes back only at the end of that sign-in (/sign-in/finish). No other way to a page of ours brings the chat back,
// and any other page removes it. A person can leave a page before its code starts, so that removal is not certain. The
// sign-in page therefore takes a chat only when its own address names it, and removes any other. It is removed too after 5 minutes, or after 30 when the person asked for a link or for
// Google in that time.
import { pageAccount } from "@/lib/saved/person";
import { ATTEMPT_HASH, attemptIn, CHAT_HASH, SIGN_IN_PAGE } from "@/lib/signIn/paths";

const KEY = "kerbscope-come-back";
/** Raise it when the shape of a kept chat changes, so that a new page never reads an old one. */
const VERSION = 2;
/** Until the person asks for a link or for Google. Somebody who only left the page open can be followed by another. */
const GOOD_UNASKED_MS = 5 * 60_000;
/** After that. Both count from the moment that the chat was kept. */
const GOOD_ASKED_MS = 30 * 60_000;
/** The new tab does not wait longer for the first one. A tab in the background of a phone can be asleep. */
const PATIENCE_MS = 2_000;

type Kept<Chat> = {
  version: number;
  at: number;
  attempt: string;
  /** The account of the page that it comes from, when somebody was signed in there. */
  account: string | null;
  /** A link was asked for, or Google. */
  isAsked?: boolean;
  chat: Chat;
};

const endOf = ({ at, isAsked }: Kept<unknown>) => at + (isAsked ? GOOD_ASKED_MS : GOOD_UNASKED_MS);

const isSignInPage = () => window.location.pathname === SIGN_IN_PAGE;
const idAfter = (start: string) => {
  const { hash } = window.location;
  return hash.startsWith(start) ? attemptIn(hash.slice(start.length)) : undefined;
};
/** On the sign-in page: the chat that it was opened for. A new load, Back and Forward keep the address. */
const namedChat = () => idAfter(CHAT_HASH) ?? idAfter(ATTEMPT_HASH);

function read(): Kept<unknown> | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Kept<unknown> | null;
    if (kept?.version !== VERSION || !kept.attempt || !kept.chat) return null;
    if (isSignInPage() && kept.attempt !== namedChat()) return null;
    const now = Date.now();
    return kept.at <= now && now < endOf(kept) ? kept : null;
  } catch {
    return null;
  }
}

function write(kept: Kept<unknown>): boolean {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(kept));
    return true;
  } catch {
    // Full, or refused.
    return false;
  }
}

export function forgetChat() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Some private windows refuse storage, and then nothing was kept.
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Removes the chat when its time is over, also while the page stays open. */
function endInTime() {
  clearTimeout(timer);
  const kept = read();
  if (!kept) forgetChat();
  else timer = setTimeout(endInTime, endOf(kept) - Date.now());
}

/** Keeps the chat, or the smaller one when there is no room for it. Gives back its attempt, when it is kept. */
export function keepChat<Chat>(chat: Chat, smaller: Chat): string | undefined {
  // An older one has no use any more, and must not stay when this one does not fit.
  forgetChat();
  const kept = {
    version: VERSION,
    at: Date.now(),
    attempt: crypto.randomUUID(),
    account: pageAccount(),
  };
  if (!write({ ...kept, chat }) && !write({ ...kept, chat: smaller })) return;
  endInTime();
  return kept.attempt;
}

type Keep = () => string | undefined;
let keepOpenChat: Keep | null = null;

/** The chat says how it is kept when a person leaves for the sign-in page from the header. Gives back what stops it. */
export function whenLeaving(keep: Keep): () => void {
  keepOpenChat = keep;
  return () => {
    if (keepOpenChat === keep) keepOpenChat = null;
  };
}

const keepOpen: Keep = () => keepOpenChat?.();

type Press = Pick<MouseEvent, "ctrlKey" | "metaKey" | "shiftKey" | "altKey"> & {
  currentTarget: HTMLAnchorElement;
};

/** For a press on a link to the sign-in page: keeps the chat, and names it in the address that the browser goes to. */
export function leaveToSignIn(press: Press, keep: Keep = keepOpen) {
  // The person stays here when the page opens in a new tab or window, so nothing has to wait.
  const staysHere = press.ctrlKey || press.metaKey || press.shiftKey || press.altKey;
  const attempt = staysHere ? undefined : keep();
  press.currentTarget.hash = attempt ? `${CHAT_HASH}${attempt}` : "";
}

/** The attempt whose end brought the browser here. */
let arrived: string | null = null;

/** Reads it from the address, and takes it out of there. On the sign-in page the chat goes on waiting for it. */
function readArrival(): string | null {
  const { pathname, search } = window.location;
  const attempt = idAfter(ATTEMPT_HASH);
  if (attempt) {
    arrived = attempt;
    const rest = isSignInPage() ? `${CHAT_HASH}${attempt}` : "";
    window.history.replaceState(window.history.state, "", `${pathname}${search}${rest}`);
  }
  return arrived;
}

/** On each load of a page, and when the browser shows one again as it was left. Gives back what stops it. */
export function endOldChat(): () => void {
  const isSignIn = isSignInPage();
  const attempt = readArrival();
  if (!isSignIn && read()?.attempt !== attempt) forgetChat();
  endInTime();
  const onShow = ({ persisted }: PageTransitionEvent) => {
    if (!persisted) return;
    if (!isSignIn) forgetChat();
    endInTime();
  };
  window.addEventListener("pageshow", onShow);
  return () => window.removeEventListener("pageshow", onShow);
}

const isForUs = ({ account }: Kept<unknown>) => account === null || account === pageAccount();

// An email link usually opens in a new tab, which cannot read the storage of the first. The first one, which still
// shows the sign-in page, gives it the chat. Only pages of our own website hear this channel, and only the tab of the
// same attempt answers: https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API
type Word =
  | { say: "ask"; attempt: string; from: string }
  | { say: "offer"; to: string; kept: Kept<unknown> }
  | { say: "taken"; attempt: string };

const channel = () => ("BroadcastChannel" in window ? new BroadcastChannel(KEY) : null);

/** For the sign-in page. Gives back what stops it. */
export function offerChat(): () => void {
  const line = read() ? channel() : null;
  if (!line) return () => {};
  line.onmessage = ({ data }: MessageEvent<Word>) => {
    const kept = read();
    if (data.say === "offer" || data.attempt !== kept?.attempt) return;
    if (data.say === "ask") line.postMessage({ say: "offer", to: data.from, kept } satisfies Word);
    else forgetChat();
  };
  return () => line.close();
}

/**
 * The chat of the sign-in that ended with this page, from this tab or from the one that waits. Only call it when the
 * page knows who is signed in. `onChat` runs at most once. Gives back what stops it.
 */
export function takeChat<Chat>(onChat: (chat: Chat) => void): () => void {
  const attempt = readArrival();
  arrived = null;
  if (!attempt) return () => {};
  const kept = read();
  if (kept) {
    forgetChat();
    if (kept.attempt === attempt && isForUs(kept)) onChat(kept.chat as Chat);
    return () => {};
  }
  const line = channel();
  if (!line) return () => {};
  const from = crypto.randomUUID();
  const patience = setTimeout(() => line.close(), PATIENCE_MS);
  const stop = () => {
    clearTimeout(patience);
    line.close();
  };
  line.onmessage = ({ data }: MessageEvent<Word>) => {
    if (data.say !== "offer" || data.to !== from) return;
    if (data.kept.version !== VERSION || data.kept.attempt !== attempt) return;
    // Its attempt has ended, also when it is not for this person.
    line.postMessage({ say: "taken", attempt } satisfies Word);
    stop();
    if (isForUs(data.kept)) onChat(data.kept.chat as Chat);
  };
  line.postMessage({ say: "ask", attempt, from } satisfies Word);
  return stop;
}

/** Whom the last request on this page was for: an address, or Google. Only in memory. */
let askedFor: string | null = null;

/**
 * The attempt to send with a request for a link or for Google. Somebody who asks for another way in than the request
 * before can be another person, on a shared computer. Then the chat does not wait any longer. After a sign-in that
 * did not work, the page knows that the same person is back.
 */
export function attemptFor(who: string): string | undefined {
  const cameBackWith = readArrival();
  const kept = read();
  if (!kept) return cameBackWith ?? undefined;
  if (kept.isAsked && askedFor !== who && cameBackWith !== kept.attempt) {
    forgetChat();
    return;
  }
  return kept.attempt;
}

/** The request went out. */
export function noteAsked(who: string) {
  askedFor = who;
  arrived = null;
  const kept = read();
  if (kept) write({ ...kept, isAsked: true });
}

export function forgetForTests() {
  clearTimeout(timer);
  arrived = null;
  askedFor = null;
}
