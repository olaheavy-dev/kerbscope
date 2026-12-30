import { renderHook, act } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { finishSteps } from "@/testing/finishSteps";

import { useChatStep } from "./useChatStep";

vi.mock("next/navigation", () => ({ usePathname: () => window.location.pathname }));

beforeEach(async () => {
  vi.restoreAllMocks();
  await finishSteps();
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

it("is away at the home address, until the person asks for the chat", () => {
  const hook = chat();
  hook.rerender({ hasChat: true });
  // Next.js draws the page again with the new address.
  hook.rerender({ hasChat: true });
  window.history.replaceState(null, "", "/");
  hook.rerender({ hasChat: true });
  expect(hook.result.current.isAway).toBe(true);
  act(() => hook.result.current.show());
  expect(hook.result.current.isAway).toBe(false);
  expect(window.location.pathname).toBe("/chat");
});

it("shows home after a Back that comes before Next.js tells of the step", () => {
  const hook = chat();
  hook.rerender({ hasChat: true });
  hook.rerender({ hasChat: true });
  window.history.replaceState(null, "", "/");
  hook.rerender({ hasChat: true });
  // The step and the Back, with no new path in between.
  act(() => {
    hook.result.current.show();
    window.history.replaceState(null, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(hook.result.current.isAway).toBe(true);
});

it("adds the step after the pop, when a conversation begins while one is on its way", () => {
  vi.spyOn(window.history, "back").mockImplementation(() => {});
  const push = vi.spyOn(window.history, "pushState");
  const hook = chat();
  hook.rerender({ hasChat: true });
  hook.rerender({ hasChat: false });
  hook.rerender({ hasChat: true });
  expect(push).toHaveBeenCalledOnce();
  window.history.replaceState(null, "", "/");
  act(() => void window.dispatchEvent(new PopStateEvent("popstate")));
  expect(push).toHaveBeenCalledTimes(2);
  expect(window.location.pathname).toBe("/chat");
  // That step back was ours, so the new conversation shows.
  expect(hook.result.current.isAway).toBe(false);
});

it("keeps the part after # when it leaves an address with no step below", () => {
  window.history.replaceState(null, "", "/chat#quote");
  chat();
  expect(window.location.pathname + window.location.hash).toBe("/#quote");
});

it("goes back from the chat's step when the conversation ends", () => {
  const back = vi.spyOn(window.history, "back").mockImplementation(() => {});
  const hook = chat();
  hook.rerender({ hasChat: true });
  hook.rerender({ hasChat: false });
  expect(back).toHaveBeenCalledOnce();
});
