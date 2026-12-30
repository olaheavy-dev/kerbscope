import { render, screen, waitFor } from "@testing-library/react";
import { useEffect, useRef, useState } from "react";

// `findBy` and `waitFor` give back only after React has run its effects (#536, `vitest.setup.ts`). Without that,
// these fail: the effect is made late on purpose, as it is by chance on a busy computer.

const busy = (ms: number) => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

/** A button that appears later, and takes the focus in an effect. */
function Late() {
  const [ready, setReady] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setTimeout(() => setReady(true), 5);
  }, []);
  useEffect(() => {
    button.current?.focus();
  }, [ready]);
  // Longer than React works in one turn, so the effect waits for the next turn.
  if (ready) busy(8);
  return ready ? <button ref={button}>Done</button> : null;
}

/** After the button is drawn, the computer is busy long enough for the timer of a wait to be due first. */
function busyOnceDrawn() {
  const observer = new MutationObserver(() => {
    observer.disconnect();
    queueMicrotask(() => queueMicrotask(() => busy(3)));
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

it.each(["findBy", "waitFor"])("%s gives back after the effects", async (wait) => {
  render(<Late />);
  busyOnceDrawn();
  const button =
    wait === "findBy"
      ? await screen.findByRole("button")
      : await waitFor(() => screen.getByRole("button"));
  expect(button).toHaveFocus();
});
