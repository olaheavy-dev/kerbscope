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
