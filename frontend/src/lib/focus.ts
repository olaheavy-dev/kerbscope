/**
 * True when the person has moved on to something outside this part of the page. A result that arrives
 * late must not take the focus, or the page, away from what they are doing.
 */
export function isBusyElsewhere(part: Element | null): boolean {
  const active = document.activeElement;
  return active !== null && active !== document.body && !part?.contains(active);
}
