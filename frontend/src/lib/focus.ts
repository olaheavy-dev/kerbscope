/**
 * True when the person has moved on to something outside this part of the page. A result that arrives
 * late must not take the focus, or the page, away from what they are doing.
 *
 * Safari on a Mac gives a pressed button no focus. The window around it gets it, and that is not moving on.
 */
export function isBusyElsewhere(part: Element | null): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body) return false;
  return !part?.contains(active) && !active.contains(part);
}
