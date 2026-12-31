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

/** What Next.js calls the page for an address that is not ours. */
export const NOT_FOUND_PAGE = "/_not-found";
