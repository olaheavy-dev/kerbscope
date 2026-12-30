import { renderHook, act } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { useChatStep } from "./useChatStep";

vi.mock("next/navigation", () => ({ usePathname: () => window.location.pathname }));

beforeEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

const chat = () =>
  renderHook(({ hasChat }) => useChatStep(hasChat), { initialProps: { hasChat: false } });

it("adds one step with the first turn, holding marks only", () => {
  const push = vi.spyOn(window.history, "pushState");
  const hook = chat();
  hook.rerender({ hasChat: true });
  hook.rerender({ hasChat: true });
  act(() => hook.result.current.show());
  expect(push).toHaveBeenCalledOnce();
  expect(window.location.pathname).toBe("/chat");
  expect(window.history.state).toEqual({ kerbscopeChat: true });
});

it("is away on the marked home step, until the person asks for something", () => {
  const hook = chat();
  hook.rerender({ hasChat: true });
  // Next.js draws the page again with the new address.
  hook.rerender({ hasChat: true });
  window.history.replaceState({ kerbscopeHome: true }, "", "/");
  hook.rerender({ hasChat: true });
  expect(hook.result.current.isAway).toBe(true);
  act(() => hook.result.current.show());
  expect(hook.result.current.isAway).toBe(false);
  expect(window.location.pathname).toBe("/chat");
});

it("shows the chat after a link to the home page", () => {
  const hook = chat();
  hook.rerender({ hasChat: true });
  // Next.js draws the page again with the new address.
  hook.rerender({ hasChat: true });
  window.history.replaceState(null, "", "/");
  hook.rerender({ hasChat: true });
  expect(hook.result.current.isAway).toBe(false);
  expect(window.location.pathname).toBe("/chat");
});

it("goes back from the chat's step when the conversation ends", () => {
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  const hook = chat();
  hook.rerender({ hasChat: true });
  hook.rerender({ hasChat: false });
  expect(back).toHaveBeenCalledOnce();
});
