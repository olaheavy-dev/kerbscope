import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { InfoButton } from "@/components/InfoButton";

// What the button does in real browsers, with its place on the screen, is in e2e/info-button.spec.ts.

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

it("closes with Escape, and keeps that press from the window behind it", () => {
  show();
  const behind = vi.fn();
  document.addEventListener("keydown", behind);
  fireEvent.click(button());
  const wasLeftAlone = fireEvent.keyDown(button(), { key: "Escape" });
  expect(isOpen()).toBe(false);
  expect(wasLeftAlone).toBe(false);
  // With nothing open, Escape belongs to the window again.
  expect(fireEvent.keyDown(button(), { key: "Escape" })).toBe(true);
  expect(behind).toHaveBeenCalledTimes(1);
  document.removeEventListener("keydown", behind);
});

it("closes when the keyboard moves on", () => {
  show();
  act(() => button().focus());
  fireEvent.click(button());
  act(() => screen.getByRole("link").focus());
  expect(isOpen()).toBe(false);
});
