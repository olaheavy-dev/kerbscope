import { PAGES } from "@/lib/pages";

export const SIGN_IN_PAGE = "/sign-in";
/** Where Neon sends the browser after the email link or Google. It answers with a redirect and shows nothing. */
export const FINISH_PATH = "/sign-in/finish";
/** The calls of the sign-in page and the account menu, which our own web server answers. */
export const SIGN_IN_CALLS = {
  email: "/api/auth/email",
  google: "/api/auth/google",
  signOut: "/api/auth/sign-out",
} as const;

export const SIGN_IN_PATHS: readonly string[] = [FINISH_PATH, ...Object.values(SIGN_IN_CALLS)];

/** The chat's address goes to the home page when it is loaded, and nobody returns to the sign-in page. */
const NOT_TO_RETURN_TO = ["/chat", SIGN_IN_PAGE];

/**
 * The page to return to after sign-in. Only a whole match with the list of our own pages counts, so there is no
 * address to take apart, and no trick with slashes, letters or another host can work. All else is the home page.
 */
export function returnPath(wanted: unknown): string {
  return typeof wanted === "string" && PAGES.includes(wanted) && !NOT_TO_RETURN_TO.includes(wanted)
    ? wanted
    : "/";
}

/** What the sign-in page says when a person comes back without being signed in. The address holds only this word. */
export const RETURN_STATES = [
  "expired",
  "unusable",
  "google-cancelled",
  "google-failed",
  "limit-tries",
  "unavailable",
] as const;
export type ReturnState = (typeof RETURN_STATES)[number];

export const returnState = (word: unknown): ReturnState | undefined =>
  RETURN_STATES.find((state) => state === word);

/** What our server answers when a person asks for an email link or for Google. */
export type AskState =
  | "sent"
  | "wrong-email"
  | "limit-hour"
  | "limit-day"
  | "limit-month"
  | "limit-tries"
  | "unavailable";
