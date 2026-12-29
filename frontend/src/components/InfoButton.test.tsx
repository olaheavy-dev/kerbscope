import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InfoButton } from "@/components/InfoButton";

// Escape, a press outside and the place on the screen need a real browser: e2e/info-button.spec.ts.

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const WORDS = "A dealer sells cars as a business.";
const button = () => screen.getByRole("button", { name: "About dealers" });
const isOpen = () => button().getAttribute("aria-expanded") === "true";
const later = (ms = 1000) => act(() => vi.advanceTimersByTime(ms));
const show = () =>
  render(
    <div data-testid="around">
      <InfoButton about="About dealers">{WORDS}</InfoButton>
      <a href="#next">Next</a>
    </div>,
  );
const enter = (element: Element, pointerType = "mouse") =>
  fireEvent.pointerOver(element, { pointerType });
const leave = (element: Element, pointerType = "mouse") =>
  fireEvent.pointerOut(element, { pointerType });

it("has a name that says what it explains, and gives its text to a screen reader", () => {
  show();
  expect(button()).toHaveAccessibleDescription(WORDS);
  expect(button()).toHaveAttribute("type", "button");
  expect(isOpen()).toBe(false);
});

it("opens with a press and closes with a second one", () => {
  show();
  fireEvent.click(button());
  expect(isOpen()).toBe(true);
  fireEvent.click(button());
  expect(isOpen()).toBe(false);
});

it("opens under a mouse, stays while the mouse is on the text, and then goes", () => {
  show();
  const text = screen.getByText(WORDS);
  enter(button());
  later();
  expect(isOpen()).toBe(true);
  leave(button());
  later(100);
  enter(text);
  later();
  expect(isOpen()).toBe(true);
  leave(text);
  later();
  expect(isOpen()).toBe(false);
});

it("stays open after the mouse leaves when the person pressed it", () => {
  show();
  enter(button());
  later();
  fireEvent.click(button());
  expect(isOpen()).toBe(true);
  leave(button());
  later();
  expect(isOpen()).toBe(true);
  fireEvent.click(button());
  expect(isOpen()).toBe(false);
});

it("does not open twice for a finger, which also sends pointer events", () => {
  show();
  enter(button(), "touch");
  later();
  expect(isOpen()).toBe(false);
  fireEvent.click(button());
  expect(isOpen()).toBe(true);
});

it("closes when the keyboard moves on", () => {
  show();
  act(() => button().focus());
  fireEvent.click(button());
  act(() => screen.getByRole("link").focus());
  expect(isOpen()).toBe(false);
});

// Next.js 16 runs from Safari 16.4, and Safari has the popover from version 17.
describe("in a browser without the popover", () => {
  const { showPopover, hidePopover } = HTMLElement.prototype;
  beforeEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
  });
  afterEach(() => {
    cleanup();
    Object.assign(HTMLElement.prototype, { showPopover, hidePopover });
  });

  it("keeps the text closed at first, with the same names for a screen reader", () => {
    show();
    expect(screen.getByText(WORDS)).not.toBeVisible();
    expect(isOpen()).toBe(false);
    expect(button()).toHaveAccessibleDescription(WORDS);
  });

  it("opens in the page with a press, and closes with a second one", () => {
    show();
    for (let time = 0; time < 2; time++) {
      fireEvent.click(button());
      expect(isOpen()).toBe(true);
      expect(screen.getByText(WORDS)).toBeVisible();
      fireEvent.click(button());
      expect(isOpen()).toBe(false);
      expect(screen.getByText(WORDS)).not.toBeVisible();
    }
  });

  it("closes with Escape, and only then leaves Escape to the window", () => {
    show();
    fireEvent.click(button());
    // false: the browser may not close the window with this press.
    expect(fireEvent.keyDown(button(), { key: "Escape" })).toBe(false);
    expect(screen.getByText(WORDS)).not.toBeVisible();
    expect(fireEvent.keyDown(button(), { key: "Escape" })).toBe(true);
  });

  it("leaves Escape to a window that opened over it", () => {
    show();
    fireEvent.click(button());
    const over = document.createElement("dialog");
    over.setAttribute("open", "");
    document.body.append(over);
    expect(fireEvent.keyDown(over, { key: "Escape" })).toBe(true);
    expect(isOpen()).toBe(true);
    over.remove();
    expect(fireEvent.keyDown(button(), { key: "Escape" })).toBe(false);
    expect(isOpen()).toBe(false);
  });

  it("moves nothing on the page when a mouse passes or the keyboard goes on", () => {
    show();
    enter(button());
    later();
    expect(isOpen()).toBe(false);
    act(() => button().focus());
    fireEvent.click(button());
    act(() => screen.getByRole("link").focus());
    expect(isOpen()).toBe(true);
  });

  it.each([false, true])("goes with its card, open: %s", (opened) => {
    const { unmount } = show();
    if (opened) fireEvent.click(button());
    expect(unmount).not.toThrow();
  });
});
