// The chat that waits while a person signs in (#586). It is in this tab's own storage, never in an address, because it
// holds a number plate. It is read once and removed, and after 30 minutes it no longer counts.

const KEY = "kerbscope-come-back";
/** Raise it when the shape of a kept chat changes, so that a new page never reads an old one. */
const VERSION = 1;
const GOOD_FOR_MS = 30 * 60_000;
/** The new tab does not wait longer for the first one. A tab in the background of a phone can be asleep. */
const PATIENCE_MS = 2_000;

type Kept<Chat> = { version: number; at: number; chat: Chat };

function read(): Kept<unknown> | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Kept<unknown> | null;
    const age = Date.now() - Number(kept?.at);
    return kept?.version === VERSION && kept.chat && age >= 0 && age < GOOD_FOR_MS ? kept : null;
  } catch {
    return null;
  }
}

export function forgetChat() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Some private windows refuse storage, and then nothing was kept.
  }
}

/** Keeps the chat, or the smaller one when there is no room for it. */
export function keepChat<Chat>(chat: Chat, smaller: Chat) {
  for (const each of [chat, smaller]) {
    try {
      const kept: Kept<Chat> = { version: VERSION, at: Date.now(), chat: each };
      sessionStorage.setItem(KEY, JSON.stringify(kept));
      return;
    } catch {
      // Full, or refused.
    }
  }
}

let keepOpenChat: (() => void) | null = null;

/** The chat says how it is kept when a person leaves for the sign-in page from the header. Gives back what stops it. */
export function whenLeaving(keep: () => void): () => void {
  keepOpenChat = keep;
  return () => {
    if (keepOpenChat === keep) keepOpenChat = null;
  };
}

export const leaveToSignIn = () => keepOpenChat?.();

/** The chat from before the sign-in, once. */
export function takeChat<Chat>(): Chat | null {
  const kept = read();
  forgetChat();
  return kept ? (kept.chat as Chat) : null;
}

// An email link usually opens in a new tab, which cannot read the storage of the first. The first one, which still
// shows the sign-in page, gives it the chat. Only pages of our own website hear this channel:
// https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API
type Word =
  | { say: "ask"; from: string }
  | { say: "offer"; to: string; kept: Kept<unknown> }
  | { say: "taken" };

const channel = () => ("BroadcastChannel" in window ? new BroadcastChannel(KEY) : null);

/** For the sign-in page. Gives back what stops it. */
export function offerChat(): () => void {
  const line = read() ? channel() : null;
  if (!line) return () => {};
  line.onmessage = ({ data }: MessageEvent<Word>) => {
    const kept = read();
    if (data.say === "ask" && kept)
      line.postMessage({ say: "offer", to: data.from, kept } satisfies Word);
    if (data.say === "taken") forgetChat();
  };
  return () => line.close();
}

/** For a new tab with a person who is signed in. `onChat` runs at most once. Gives back what stops it. */
export function askForChat<Chat>(onChat: (chat: Chat) => void): () => void {
  const line = channel();
  if (!line) return () => {};
  const from = crypto.randomUUID();
  const timer = setTimeout(() => line.close(), PATIENCE_MS);
  const stop = () => {
    clearTimeout(timer);
    line.close();
  };
  line.onmessage = ({ data }: MessageEvent<Word>) => {
    if (data.say !== "offer" || data.to !== from || data.kept.version !== VERSION) return;
    line.postMessage({ say: "taken" } satisfies Word);
    stop();
    onChat(data.kept.chat as Chat);
  };
  line.postMessage({ say: "ask", from } satisfies Word);
  return stop;
}
