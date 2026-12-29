import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Activity, useInsertionEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { DetailsDialog, leaveUnusedStep } from "@/components/DetailsDialog";

let moves = 0;
window.addEventListener("popstate", () => moves++);

/** Waits until the browser has made every step that was asked for, and the steps that follow from them. */
async function settle() {
  await act(async () => {
    // One step can ask for the next. So wait for several turns of the browser with no step in them, not
    // for a fixed time, which a busy machine can use up.
    for (let quiet = 0; quiet < 5; quiet++) {
      const seen = moves;
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (moves !== seen) quiet = -1;
    }
  });
}

afterEach(async () => {
  cleanup();
  await settle();
});

function Page() {
  return (
    <>
      <DetailsDialog title="The quote" label="Open the quote">
        <DetailsDialog title="The car" label="Open the car">
          Inside
        </DetailsDialog>
      </DetailsDialog>
      <DetailsDialog title="The other" label="Open the other">
        Else
      </DetailsDialog>
    </>
  );
}

const PARENT: Record<string, string | null> = { quote: null, car: "quote", other: null };

const opened = () => [...document.querySelectorAll("dialog")].filter((dialog) => dialog.open);
const nameOf = (dialog: HTMLDialogElement) =>
  dialog.querySelector("h2")!.textContent!.replace("The ", "");
const button = (name: string) =>
  screen.getByRole("button", { name: `Open the ${name}`, hidden: true });
const stepNumber = (): number => window.history.state?.kerbscopeWindow ?? 0;

/** What a person, a phone or the browser can do. Each does nothing where it cannot be done. */
const ACTIONS = {
  quote: () => opened().length === 0 && fireEvent.click(button("quote")),
  other: () => opened().length === 0 && fireEvent.click(button("other")),
  car: () =>
    opened().at(-1) && nameOf(opened().at(-1)!) === "quote" && fireEvent.click(button("car")),
  back: () => opened().length > 0 && window.history.back(),
  forward: () => window.history.forward(),
  close: () => {
    const top = opened().at(-1);
    if (top) fireEvent.click(top.querySelector("h2 + button")!);
  },
  escape: () => {
    const top = opened().at(-1);
    if (!top) return;
    fireEvent(top, new Event("cancel", { cancelable: true }));
    top.close();
  },
  reload: () => "reload",
};
type Action = keyof typeof ACTIONS;

async function walk(actions: Action[]) {
  let page = render(<Page />);
  await settle();
  const start = window.history.length;
  const done: Action[] = [];
  for (const action of actions) {
    done.push(action);
    const why = `after ${done.join(", ")}`;
    const before = opened().map(nameOf);
    if (action === "reload") {
      // The history stays, and the page starts again with every window closed.
      page.unmount();
      // What the module does when the browser loads it again.
      leaveUnusedStep();
      page = render(<Page />);
    } else {
      ACTIONS[action]();
    }
    await settle();

    const now = opened().map(nameOf);
    // A window is on the screen only over the window that holds its button. The page's scroll lock is
    // `html:has(dialog:modal)`, so it is on exactly while one of these is open.
    now.forEach((name, i) => expect(PARENT[name], why).toBe(now[i - 1] ?? null));
    // No step is left that has no window: one press of Back must never do nothing.
    if (now.length === 0) expect(stepNumber(), why).toBe(0);
    else expect(stepNumber(), why).toBeGreaterThan(0);

    const wanted: Partial<Record<Action, string[]>> = {
      quote: before.length ? before : ["quote"],
      other: before.length ? before : ["other"],
      car: before.at(-1) === "quote" ? ["quote", "car"] : before,
      back: before.slice(0, -1),
      close: before.slice(0, -1),
      escape: before.slice(0, -1),
      forward: before,
      reload: [],
    };
    expect(now, why).toEqual(wanted[action]);
    // Opening puts the focus on the button, which is where the browser's dialog gives it back to. The test in
    // e2e/quote.spec.ts checks the giving back.
    if (action === "quote" || action === "other" || action === "car") {
      if (now.length > before.length) expect(document.activeElement, why).toBe(button(action));
    }
  }

  // Every button still opens its window, and one press of Back closes it.
  while (opened().length > 0) {
    ACTIONS.close();
    await settle();
  }
  for (const names of [["quote", "car"], ["other"]]) {
    for (const name of names) {
      fireEvent.click(button(name));
      await settle();
      expect(nameOf(opened().at(-1)!), `${done.join(", ")}: ${name} opens`).toBe(name);
    }
    for (let left = names.length - 1; left >= 0; left--) {
      window.history.back();
      await settle();
      expect(opened().length, `${done.join(", ")}: Back closes ${names[left]}`).toBe(left);
    }
  }
  expect(stepNumber(), done.join(", ")).toBe(0);
  expect(window.history.length, done.join(", ")).toBeLessThanOrEqual(start + 2);
  page.unmount();
  await settle();
}

it.each([
  ["Forward to the closed car, then Close", ["quote", "car", "back", "forward", "close"]],
  ["a reload with both open", ["quote", "car", "reload"]],
] as [string, Action[]][])("keeps every button working after %s", async (_name, actions) => {
  await walk(actions);
});

it("keeps every button working through many orders of opening, closing and moving", async () => {
  // A fixed seed, so that a failure comes back on the next run.
  let seed = 61;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  // Opening is listed twice, so that more walks have windows to close.
  const pool: Action[] = [
    "quote",
    "quote",
    "car",
    "car",
    "other",
    "back",
    "back",
    "forward",
    "forward",
    "close",
    "close",
    "escape",
    "reload",
  ];
  for (let number = 0; number < 30; number++) {
    await walk(Array.from({ length: 8 }, () => pool[Math.floor(random() * pool.length)]!));
  }
}, 30_000);

it("opens a window that is asked for before the browser has finished closing the last one", async () => {
  render(<Page />);
  fireEvent.click(button("quote"));
  ACTIONS.close();
  fireEvent.click(button("other"));
  expect(opened().map(nameOf)).toEqual(["other"]);
  await settle();
  expect(opened().map(nameOf)).toEqual(["other"]);
  window.history.back();
  await settle();
  expect(opened()).toHaveLength(0);
  expect(stepNumber()).toBe(0);
});

it("closes both windows when both Close buttons are pressed at once", async () => {
  render(<Page />);
  fireEvent.click(button("quote"));
  fireEvent.click(button("car"));
  ACTIONS.close();
  ACTIONS.close();
  await settle();
  expect(opened()).toHaveLength(0);
  expect(stepNumber()).toBe(0);
  fireEvent.click(button("quote"));
  expect(opened()).toHaveLength(1);
});

/** Next.js adds the new page's history step in an insertion effect, in the commit that hides the old page. */
function Link({ isPressed }: { isPressed: boolean }) {
  useInsertionEffect(() => {
    if (isPressed) window.history.pushState({}, "", "/privacy");
  }, [isPressed]);
  return null;
}

/** The chat page as Next.js keeps it: hidden, not removed, while another page shows. */
const chat = (isLeft: boolean) => (
  <>
    <Activity mode={isLeft ? "hidden" : "visible"}>
      <Page />
    </Activity>
    <Link isPressed={isLeft} />
  </>
);

it("closes a window when its page is hidden, so that the return starts clean", async () => {
  const page = render(chat(false));
  fireEvent.click(button("quote"));
  // A step back asked for before the link's page is added would undo the press. A real browser can do that,
  // and this one does not show it, so we check that none is asked for.
  const back = vi.spyOn(window.history, "back");
  page.rerender(chat(true));
  await settle();
  expect(back).not.toHaveBeenCalled();
  back.mockRestore();
  expect(opened()).toHaveLength(0);
  // The page that the link asked for stays: closing the window did not undo the press.
  expect(window.location.pathname).toBe("/privacy");

  // Back to the chat, over the step that the window left behind.
  await act(async () => window.history.back());
  await settle();
  page.rerender(chat(false));
  await settle();
  expect(opened()).toHaveLength(0);
  expect(document.body).not.toHaveTextContent("Open the car");
  expect(stepNumber()).toBe(0);
  fireEvent.click(button("quote"));
  await settle();
  window.history.back();
  await settle();
  expect(opened()).toHaveLength(0);
});

it("leaves no step behind when an open window is taken away", async () => {
  const page = render(<Page />);
  fireEvent.click(button("quote"));
  page.rerender(<></>);
  await settle();
  expect(stepNumber()).toBe(0);
});

it("goes on after the browser brings the page back without finishing a step", async () => {
  render(<Page />);
  fireEvent.click(button("quote"));
  // The page went into the back/forward cache, and the step back never reported.
  const back = vi.spyOn(window.history, "back").mockImplementationOnce(() => {});
  ACTIONS.close();
  back.mockRestore();
  fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
  await settle();
  expect(stepNumber()).toBe(0);
  fireEvent.click(button("other"));
  await settle();
  expect(stepNumber()).toBeGreaterThan(0);
});
