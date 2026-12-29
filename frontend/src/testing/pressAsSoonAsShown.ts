import { screen } from "@testing-library/react";

/**
 * Presses a button in the same moment as something appears: right after the drawing is on the page, and before
 * React runs the later effects of that drawing. Returns how many times it has pressed.
 */
export function pressAsSoonAsShown(
  name: string,
  shows: () => Element | null = () => screen.queryByRole("button", { name }),
): () => number {
  let presses = 0;
  const observer = new MutationObserver(() => {
    if (!shows()) return;
    observer.disconnect();
    presses += 1;
    // Not fireEvent, which can make React finish its effects first.
    screen.getByRole("button", { name }).click();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => presses;
}
