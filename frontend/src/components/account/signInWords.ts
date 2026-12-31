import type { AskState, ReturnState } from "@/lib/signIn/paths";

export type Notice = {
  /** "calm" when nothing is wrong: a choice of the person, or a limit. */
  tone: "good" | "calm" | "warning" | "danger";
  title: string;
  line: string;
};

export type NoticeName = Exclude<AskState | ReturnState, "sent"> | "offline";

/** The first three are the approved words of #211. The owner still has to see the others (#567). */
export const NOTICES: Record<NoticeName, Notice> = {
  expired: {
    tone: "warning",
    title: "This sign-in link has expired or was already used",
    line: "Links work once for security. Enter your email to get a fresh one.",
  },
  "wrong-email": {
    tone: "danger",
    title: "Enter a valid email address",
    line: "Check for a missing @ or domain, such as alex@example.com.",
  },
  "google-cancelled": {
    tone: "calm",
    title: "Google sign-in was cancelled",
    line: "Nothing was changed. You can try Google again or use an email link instead.",
  },
  "google-failed": {
    tone: "warning",
    title: "Google sign-in did not finish",
    line: "Nothing was changed. You can try Google again or use an email link instead.",
  },
  "other-browser": {
    tone: "warning",
    title: "This link was opened in a different browser",
    line: "A link works only in the browser that asked for it. Enter your email to get a new one here.",
  },
  "limit-hour": {
    tone: "calm",
    title: "You have reached the limit for sign-in links",
    line: "Open the newest link in your inbox, continue with Google, or try again in an hour.",
  },
  "limit-day": {
    tone: "calm",
    title: "We cannot send more sign-in links today",
    line: "Continue with Google, or try again tomorrow.",
  },
  unavailable: {
    tone: "warning",
    title: "Sign-in is not available right now",
    line: "Try again in a few minutes. You can still check a car without an account.",
  },
  offline: {
    tone: "warning",
    title: "You are offline",
    line: "Check your internet connection and try again.",
  },
};

/** The first sentence is approved. The rest replaces "to return straight to YP17 KRI", which comes with Save. */
export const SENT = {
  title: "Check your email",
  before: "We sent a one-time sign-in link to ",
  after: ". Open it on this device, in this browser, within 15 minutes.",
  spam: "If you cannot find it, check your spam folder.",
};
