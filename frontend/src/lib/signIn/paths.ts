import { PAGES } from "@/lib/pages";

export const SIGN_IN_PAGE = "/sign-in";
/** Where Neon sends the browser after the email link or Google. It answers with a redirect and shows nothing. */
export const FINISH_PATH = "/sign-in/finish";
/** The calls of the sign-in page and the account menu, which our own web server answers. */
export const SIGN_IN_CALLS = {
  email: "/api/auth/email",
  google: "/api/auth/google",
  signOut: "/api/auth/sign-out",
  account: "/api/auth/account",
} as const;

/** With each call about saved things: the code of the account that the page was drawn for (src/lib/saved/person.ts). */
export const ACCOUNT_HEADER = "x-kerbscope-account";
/** Our web server's answer when another person is signed in now. Our API never uses this status. */
export const OTHER_ACCOUNT = 412;

/**
 * Before the id of a sign-in attempt, at the end of a sign-in (src/lib/saved/comeBack.ts). A browser never sends this
 * part of an address, so no server and no log has it.
 */
export const ATTEMPT_HASH = "#signed-in=";
/**
 * Before the same id in the address of the sign-in page, while a chat waits there. The page that kept the chat puts it
 * in, so the address says that this page was opened for that chat.
 */
export const CHAT_HASH = "#chat=";
/** The id, when it is one. It ends up in an address, so nothing else may pass. */
export const attemptIn = (sent: unknown): string | undefined =>
  typeof sent === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(sent)
    ? sent
    : undefined;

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
