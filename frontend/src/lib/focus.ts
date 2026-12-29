/**
 * True when the person has moved on to something outside this part of the page. A result that arrives
 * late must not take the focus, or the page, away from what they are doing.
 *
 * Safari on a Mac gives a pressed button no focus. Something around it gets it, such as the window. So give the
 * element that had the focus at the press: a focus that is still there is not moving on.
 */
export function isBusyElsewhere(part: Element | null, atPress: Element | null): boolean {
  const active = document.activeElement;
  if (active === null || active === document.body) return false;
  if (part?.contains(active)) return false;
  return !(active === atPress && active.contains(part));
}
