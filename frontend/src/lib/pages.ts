/** Every page that this website has. A test compares it with the files in src/app. */
export const PAGES: readonly string[] = [
  "/",
  "/about",
  // The home page with a conversation. No file has it (#526).
  "/chat",
  "/guides",
  "/guides/can-i-return-a-faulty-car",
  "/guides/how-to-read-a-used-cars-mot-history",
  "/guides/is-my-garage-bill-right",
  "/guides/what-each-mot-result-means",
  "/guides/what-to-check-when-you-view-a-used-car",
  "/privacy",
  // Only when sign-in is on (src/lib/signIn/settings.ts). Without it, this address is not a page.
  "/sign-in",
];

/** Where the pages with the account in their header are, for our own server only (src/app/with-account). */
const TWINS = "/with-account";
const HAS_NO_TWIN = ["/chat", "/sign-in"];

/** The page that src/proxy.ts shows for this address while sign-in is on, or nothing when there is only one. */
export function twinOf(pathname: string): string | undefined {
  // The chat's address is the home page (next.config.ts).
  const page = pathname === "/chat" ? "/" : pathname;
  if (!PAGES.includes(page) || HAS_NO_TWIN.includes(page)) return;
  return page === "/" ? TWINS : `${TWINS}${page}`;
}

export const isTwin = (pathname: string) => pathname === TWINS || pathname.startsWith(`${TWINS}/`);

/** The page's own address, also for its twin. */
export const withoutTwin = (pathname: string) =>
  isTwin(pathname) ? pathname.slice(TWINS.length) || "/" : pathname;

export const TWIN_PAGES = PAGES.filter((page) => !HAS_NO_TWIN.includes(page)).flatMap(
  (page) => twinOf(page) ?? [],
);

/** What Next.js calls the page for an address that is not ours. */
export const NOT_FOUND_PAGE = "/_not-found";
