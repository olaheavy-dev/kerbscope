import { ACCOUNT_HEADER, SIGN_IN_CALLS } from "@/lib/signIn/paths";

// Whose page is this? (#586) A browser can have two people, one after the other, and a tab that stays open knows only
// the first. So a page remembers the account that it was drawn for, as a code that means nothing elsewhere
// (`accountCode` in src/lib/signIn/neon.ts), and sends it with each call about saved things. Our web server refuses the
// call when another person is signed in now, and the page then starts again with nothing on it.

/** Sign-outs in this tab, for a page that the browser kept and shows again. It says nothing about who. */
const ENDED_KEY = "kerbscope-signed-out";
const CHANNEL = "kerbscope-account";

/** The account of this page, from the first time that somebody was signed in on it. It stays after a sign-out. */
let account: string | null = null;
let hasEnded = false;
/** A call said that nobody is signed in any more, and the header still shows the account. */
let isHeaderOld = false;
/** Draws the header again, for who is signed in now. */
let drawHeader = () => {};

export const pageAccount = () => account;
/** For our web server, with each call about saved things. */
export const accountHeaders = () => ({ headers: { [ACCOUNT_HEADER]: account ?? "" } });

/** The browser itself, which a test replaces. */
export const place = {
  /** Loads this page anew, also when only the address of the chat differs, and leaves the old one out of the history. */
  load: () => window.location.replace(window.location.pathname),
};

/** Shows nothing more of this page, and loads it anew for whoever is signed in now. */
function startAgain() {
  if (hasEnded) return;
  hasEnded = true;
  document.documentElement.style.visibility = "hidden";
  place.load();
}

/** The header says for whom it was drawn: a code, or null for nobody. */
export function showAccount(code: string | null) {
  if (code === null) return;
  isHeaderOld = false;
  if (account === null) account = code;
  else if (account !== code) startAgain();
}

/** Our web server refused a call, because another person is signed in now. */
export function onOtherAccount() {
  if (account !== null) startAgain();
  // Nobody was signed in when this page was drawn. The header shows the account before anything is saved in it.
  else drawHeader();
}

/** Our web server says that nobody is signed in. */
export const noteSignedOut = () => void (isHeaderOld = account !== null);
export const isSignedOut = () => isHeaderOld;
/** Takes the name and My cars out of the header after that. Not while My cars is open: it says so itself. */
export function drawOldHeader() {
  if (!isHeaderOld) return;
  isHeaderOld = false;
  drawHeader();
}

async function signedInNow(): Promise<string | null> {
  const answer = await fetch(SIGN_IN_CALLS.account, { method: "POST" });
  if (!answer.ok) throw new Error("No answer");
  return ((await answer.json()) as { account: string | null }).account;
}

const signOuts = () => {
  try {
    return sessionStorage.getItem(ENDED_KEY);
  } catch {
    return null;
  }
};
function noteSignOut() {
  try {
    sessionStorage.setItem(ENDED_KEY, crypto.randomUUID());
  } catch {
    // Some private windows refuse storage.
  }
}

/** This tab signed out. The other tabs of this browser show nothing more of the person either. */
export function tellSignedOut() {
  noteSignOut();
  // This page goes to the home page itself. It hears its own word too.
  hasEnded = true;
  if (!("BroadcastChannel" in window)) return;
  const line = new BroadcastChannel(CHANNEL);
  line.postMessage("signed-out");
  line.close();
}

/** Watches for another person while the page is open. Gives back what stops it. */
export function watchAccount(draw: () => void): () => void {
  drawHeader = draw;
  const atStart = signOuts();
  const line = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
  if (line)
    line.onmessage = () => {
      noteSignOut();
      if (account !== null) startAgain();
    };

  /** The person comes back to this tab. */
  const onReturn = () => {
    if (account === null || document.visibilityState === "hidden") return;
    signedInNow().then(
      (now) => {
        // Signed out: the chat stays, as on every page with no account. The name and My cars go.
        if (now === null) draw();
        else showAccount(now);
      },
      // No connection. Our web server still looks at every call.
      () => {},
    );
  };
  /** Back or Forward can show a page as it was left. */
  const onShow = ({ persisted }: PageTransitionEvent) => {
    if (!persisted) return;
    // The page that signed out can come back too.
    hasEnded = false;
    if (signOuts() !== atStart) return startAgain();
    if (account === null) return;
    document.documentElement.style.visibility = "hidden";
    signedInNow().then((now) => {
      if (now === account) document.documentElement.style.visibility = "";
      else startAgain();
    }, startAgain);
  };
  window.addEventListener("focus", onReturn);
  document.addEventListener("visibilitychange", onReturn);
  window.addEventListener("pageshow", onShow);
  return () => {
    if (drawHeader === draw) drawHeader = () => {};
    line?.close();
    window.removeEventListener("focus", onReturn);
    document.removeEventListener("visibilitychange", onReturn);
    window.removeEventListener("pageshow", onShow);
  };
}

export function forgetForTests() {
  account = null;
  hasEnded = false;
  isHeaderOld = false;
  document.documentElement.style.visibility = "";
}
