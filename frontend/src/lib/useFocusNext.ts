import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * Moves the focus to a field that the next drawing of the page brings. Ask for it in the same step as the change
 * that shows the field.
 *
 * The wish is state, not a ref, so it belongs to one drawing. Effects of an earlier drawing that still wait cannot
 * use it up, and a field that does not come with its drawing never takes the focus later.
 */
export function useFocusNext(moveTo: (field: string) => void): (field: string) => void {
  const [wish, setWish] = useState<{ field: string } | null>(null);
  const doneRef = useRef<typeof wish>(null);
  const move = useEffectEvent(moveTo);

  useEffect(() => {
    // Next.js runs this again when a person comes back to the page, so each wish moves the focus once.
    if (!wish || doneRef.current === wish) return;
    doneRef.current = wish;
    move(wish.field);
  }, [wish]);

  return (field) => setWish({ field });
}
