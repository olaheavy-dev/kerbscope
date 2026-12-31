/** The longest address that can receive an email: https://www.rfc-editor.org/errata/eid1690 */
const LONGEST = 254;
// Something, an @, and a domain with a dot. Only the email itself shows whether an address works.
const FORM = /^[^\s@<>()[\]\\,;:"]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9-]{2,}$/i;

/** The address without spaces round it, or nothing when it cannot be one. */
export function emailAddress(typed: unknown): string | undefined {
  if (typeof typed !== "string") return;
  const address = typed.trim();
  return address.length <= LONGEST && FORM.test(address) ? address : undefined;
}
