import { connection } from "next/server";
import { cache, type ComponentType, type ReactNode } from "react";

/** One for each drawing of a page on the server, so two people never share one. */
const drawing = cache((): { account?: ReactNode } => ({}));

/** What the header of this page shows about the account: nothing, except on a page made with `withAccount`. */
export const accountPart = () => drawing().account;

/**
 * The same page with `account` in its header. That part needs a new answer for each request, and an ordinary page is
 * made once and kept by browsers and caches. So each page of the website has a twin in src/app/with-account, and
 * src/proxy.ts sends a person there only while sign-in is on. Nothing changes for the ordinary page.
 *
 * It can show a person's email address, so its scripts need the nonce of its policy (src/lib/csp.ts). For that it is
 * made for each request: the page file has `export const instant = false`.
 */
export function withAccount<Props extends object>(Page: ComponentType<Props>, account: ReactNode) {
  return async function PageWithAccount(props: Props) {
    await connection();
    // React draws this before the page inside it, which then finds the part.
    drawing().account = account;
    return <Page {...props} />;
  };
}
