import "@testing-library/jest-dom/vitest";

// `server-only` throws when imported outside a React Server environment; the tests import server
// modules directly.
vi.mock("server-only", () => ({}));

// jsdom does not open dialogs yet: https://github.com/jsdom/jsdom/issues/3294
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}

// jsdom has no popovers yet: https://github.com/jsdom/jsdom/issues/3721
if (typeof HTMLElement !== "undefined" && !("showPopover" in HTMLElement.prototype)) {
  const turn = (element: HTMLElement, newState: "open" | "closed") => {
    if ((element.dataset.popoverState ?? "closed") === newState) return;
    element.dataset.popoverState = newState;
    element.dispatchEvent(Object.assign(new Event("beforetoggle"), { newState }));
  };
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      turn(this, "open");
    },
    hidePopover(this: HTMLElement) {
      turn(this, "closed");
    },
  });
}

// A test looks at the page as soon as `findBy` or `waitFor` gives back. React can draw something and run its
// effects, which often move the focus, in a later turn of the event loop: then the test looks too early, on a busy
// computer (#536). Testing Library waits one timer there (`asyncWrapper` in its `pure.js`), which can be due before
// React's turn. An empty `act` waits for a turn that is queued behind React's, and runs what that turn asks for:
// https://react.dev/reference/react/act. `src/testing/lateEffect.test.tsx` fails without this.
if (typeof document !== "undefined") {
  const { act, configure, getConfig } = await import("@testing-library/react");
  // Testing Library's types leave this setting out.
  type Wrapper = (wait: () => Promise<unknown>) => Promise<unknown>;
  const { asyncWrapper } = getConfig() as unknown as { asyncWrapper: Wrapper };
  configure({
    asyncWrapper: async (wait: Parameters<Wrapper>[0]) => {
      const found = await asyncWrapper(wait);
      await act(async () => {});
      return found;
    },
  } as never);
}
