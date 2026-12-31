/**
 * Did a page of ours send this? A browser adds these headers itself, and a page cannot change them.
 * https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
 */
export function isFromOurPage(request: Request, siteOrigin: string): boolean {
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return false;
  // Every browser sends the origin with a call that changes something. None at all is refused too.
  return siteOrigin !== "" && request.headers.get("origin") === siteOrigin;
}
