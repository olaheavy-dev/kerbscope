// What the chat and the My cars window tell each other. They stand far apart on the page: the window is in the
// header, which only has it while a person is signed in.

export type Deleted = { plate: string } | { conversationId: string };

type Open = (from: HTMLElement) => void;
let open: Open | null = null;
const waiting = new Set<() => void>();
const listeners = new Set<(deleted: Deleted) => void>();

/** The window is on the page. Gives back what takes it away. */
export function offerMyCars(show: Open): () => void {
  open = show;
  for (const run of [...waiting]) run();
  waiting.clear();
  return () => {
    if (open === show) open = null;
  };
}

/** Opens My cars. The focus comes back to `from` when it closes. False when the page has no such window. */
export function openMyCars(from: HTMLElement): boolean {
  open?.(from);
  return open !== null;
}

/** Runs once, when the page says that a person is signed in. Gives back what stops it. */
export function whenSignedIn(run: () => void): () => void {
  if (open) run();
  else waiting.add(run);
  return () => void waiting.delete(run);
}

export const tellDeleted = (deleted: Deleted) => listeners.forEach((hear) => hear(deleted));

export function onDeleted(hear: (deleted: Deleted) => void): () => void {
  listeners.add(hear);
  return () => void listeners.delete(hear);
}
