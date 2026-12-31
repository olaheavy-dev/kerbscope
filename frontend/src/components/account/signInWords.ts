import type { AskState, ReturnState } from "@/lib/signIn/paths";

export type Notice = {
  /** "calm" when nothing is wrong: a choice of the person, or a limit. */
  tone: "good" | "calm" | "warning" | "danger";
  title: string;
  line: string;
};

export type NoticeName = Exclude<AskState | ReturnState, "sent"> | "offline";

/** The first three are the approved words of #211. The owner approved the others on 31 December 2026 (#567). */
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
  // Its cookie is missing. We cannot know whether the time is over or the browser is another one.
  unusable: {
    tone: "warning",
    title: "This link cannot be used in this browser",
    line: "It may have expired, or you asked for it in another browser. Enter your email to get a new one here.",
  },
  // Somebody else can have asked for this address, so it does not say who did.
  "limit-hour": {
    tone: "calm",
    title: "We cannot send another sign-in link yet",
    line: "If you have a link that you asked for in this browser, open it. You can also continue with Google, or try again in an hour.",
  },
  "limit-day": {
    tone: "calm",
    title: "We cannot send more sign-in links today",
    line: "Continue with Google, or try again tomorrow.",
  },
  "limit-month": {
    tone: "calm",
    title: "Email sign-in is not available until next month",
    line: "Continue with Google. You can still check a car without an account.",
  },
  "limit-tries": {
    tone: "calm",
    title: "Too many tries",
    line: "Try again in an hour. You can still check a car without an account.",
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

/**
 * Approved: the first sentence with #211, the rest on 31 December 2026. The words "to return straight to YP17 KRI"
 * come with Save.
 */
export const SENT = {
  title: "Check your email",
  before: "We sent a one-time sign-in link to ",
  after: ". Open it on this device, in this browser, within 15 minutes.",
  spam: "If you cannot find it, check your spam folder.",
};
