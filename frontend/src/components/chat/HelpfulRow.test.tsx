import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { api } from "@/lib/api/browser";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (Element.prototype as Partial<Element>).scrollIntoView;
});

/** Where the words go that scrolled into view. */
function scrolls() {
  const scrolled: (string | null)[] = [];
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.textContent);
  };
  return scrolled;
}

/** The person goes on to something outside the row, such as the question box. */
function moveOn() {
  const box = document.body.appendChild(document.createElement("input"));
  act(() => box.focus());
  return box;
}

const result = (status: string, toAgentId = "mot-history-analyst"): AgentRunResult => ({
  runId: "run-1",
  handoff: { fromAgent: "a", toAgent: "b", toAgentId, intent: "i", reasonCode: "topic-chosen" },
  status,
  summary: "MOT status Valid.",
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
  factIds: ["vehicle.identity", "mot.latest"],
});

const show = (status = "Completed", toAgentId?: string) =>
  render(
    <AssistantAnswer
      question="Is it safe?"
      plate="YP17KRI"
      result={result(status, toAgentId)}
      busy={false}
      onChoose={() => {}}
      onRetry={() => {}}
    />,
  );

/** Each save waits until the test says how it went. */
function saves() {
  const answers: ((status: number) => void)[] = [];
  const post = vi.spyOn(api, "POST").mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push((status) => resolve({ response: new Response(null, { status }) } as never));
      }) as never,
  );
  return {
    post,
    bodies: () => post.mock.calls.map(([, options]) => (options as { body: object }).body),
    answer: (status = 204) => act(async () => answers.shift()!(status)),
  };
}

/** A save starts on the next turn of the event loop. */
const press = (name: string) =>
  act(async () => {
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
  });
const button = (name: string) => screen.getByRole("button", { name });
const FAILED = "We could not save that. Your answer is still here.";

describe("Was this helpful?", () => {
  it.each(["Completed", "EvidenceUnavailable"])("is under an answer: %s", (s) => {
    show(s);
    expect(screen.getByText("Was this helpful?")).toBeVisible();
    for (const name of ["Yes", "No"]) expect(button(name)).toHaveAttribute("type", "button");
  });

  it.each(["PolicyBlocked", "TopicNeeded", "OffTopic", "Greeting"])(
    "is not there for %s",
    (status) => {
      show(status);
      expect(screen.queryByText("Was this helpful?")).not.toBeInTheDocument();
    },
  );

  it("saves Yes with the topic and the fact ids, then says thank you", async () => {
    const save = saves();
    show();
    await press("Yes");

    expect(save.post.mock.calls[0]![0]).toBe("/v1/assistant/ratings");
    expect(save.bodies()).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        topic: "mot-history-analyst",
        factIds: ["vehicle.identity", "mot.latest"],
        isHelpful: true,
        reasons: [],
      },
    ]);
    expect(screen.queryByText("Thank you.")).not.toBeInTheDocument();
    await save.answer();

    const thanks = screen.getByText("Thank you.");
    expect(thanks).toHaveFocus();
    // The move says it, so a live region must not say it again.
    expect(thanks.closest("[aria-live]")).toBeNull();
    expect(thanks.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Yes" })).not.toBeInTheDocument();
    expect(screen.queryByText("Was this helpful?")).not.toBeInTheDocument();
  });

  it("moves on in Safari on a Mac too, where a press puts the focus around the button", async () => {
    const save = saves();
    const { container } = show();
    container.tabIndex = -1;
    await act(async () => {
      container.focus();
      fireEvent.click(button("Yes"));
    });
    await save.answer();
    expect(screen.getByText("Thank you.")).toHaveFocus();
  });

  it("saves No at once, moves to the reasons, and loses none pressed while it saves", async () => {
    const save = saves();
    show();
    await press("No");

    expect(save.bodies()).toMatchObject([{ isHelpful: false, reasons: [] }]);
    expect(screen.getByText("What was wrong? (optional)")).toHaveFocus();

    await press("Something looks wrong");
    await press("Something is missing");
    expect(button("Something looks wrong")).toHaveAttribute("aria-pressed", "true");
    // One at a time, so a late "No" cannot replace a reason.
    expect(save.post).toHaveBeenCalledTimes(1);

    await save.answer();
    await save.answer();
    await save.answer();

    const bodies = save.bodies() as { id: string; reasons: string[] }[];
    expect(bodies.map((body) => body.reasons)).toEqual([
      [],
      ["LooksWrong"],
      ["LooksWrong", "Missing"],
    ]);
    expect(new Set(bodies.map((body) => body.id)).size).toBe(1);
    // The focus stayed on the reasons, so a live region says the thanks.
    expect(screen.getByText("Thank you.").closest("[aria-live=polite]")).not.toBeNull();
    expect(screen.getByText("Thank you.")).not.toHaveAttribute("tabindex");
    expect(button("Something is missing")).toHaveAttribute("aria-pressed", "true");
    expect(button("It did not answer my question")).toHaveAttribute("aria-pressed", "false");
    expect(button("It was hard to understand")).toHaveAttribute("aria-pressed", "false");

    await press("Something looks wrong");
    await save.answer();
    expect(save.bodies()[3]).toMatchObject({ isHelpful: false, reasons: ["Missing"] });
  });

  it("keeps the buttons when a save fails, and tries again with the same id", async () => {
    const save = saves();
    show();
    await press("Yes");
    await save.answer(503);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(screen.getByText("MOT status Valid.")).toBeVisible();
    expect(screen.queryByText("Thank you.")).not.toBeInTheDocument();
    expect(button("Yes")).toHaveAttribute("aria-pressed", "false");

    await press("Yes");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await save.answer();
    expect(screen.getByText("Thank you.")).toBeVisible();
    const [first, second] = save.bodies() as { id: string }[];
    expect(second!.id).toBe(first!.id);
  });

  it("goes back to Yes and No when No is not saved", async () => {
    const save = saves();
    show();
    await press("No");
    await save.answer(429);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(button("No")).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Something is missing" })).not.toBeInTheDocument();
  });

  it("does not mark a reason that was not saved", async () => {
    const save = saves();
    show();
    await press("No");
    await save.answer();
    await press("Something is missing");
    await save.answer(503);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(button("Something is missing")).toHaveAttribute("aria-pressed", "false");
  });

  it("brings the reasons, and then a failure, clear of the bar at the bottom", async () => {
    const scrolled = scrolls();
    const save = saves();
    show();
    await press("No");
    expect(scrolled.at(-1)).toContain("Something is missing");
    await save.answer();
    await press("Something is missing");
    await save.answer(503);
    expect(scrolled.at(-1)).toBe(FAILED);
  });

  it.each(["Yes", "No"])("leaves the page where it is when %s fails late", async (name) => {
    const scrolled = scrolls();
    const save = saves();
    show();
    await press(name);
    const box = moveOn();
    scrolled.length = 0;
    await save.answer(503);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(scrolled).toEqual([]);
    expect(box).toHaveFocus();
    box.remove();
  });

  it("says thank you aloud, and leaves the focus, when the person has moved on", async () => {
    const save = saves();
    show();
    await press("Yes");
    const box = moveOn();
    await save.answer();

    expect(screen.getByText("Thank you.").closest("[aria-live=polite]")).not.toBeNull();
    expect(box).toHaveFocus();
    box.remove();
  });

  it("goes back to Yes and No, with the focus, when a No after a saved Yes fails", async () => {
    const save = saves();
    show();
    await press("Yes");
    await press("No");
    await save.answer();
    await save.answer(503);

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(button("No")).toHaveFocus();
    expect(button("Yes")).toBeVisible();
    expect(screen.queryByText("Thank you.")).not.toBeInTheDocument();
  });

  it("sends one Yes for two presses, so a second save cannot fail beside the thanks", async () => {
    const save = saves();
    show();
    await press("Yes");
    await press("Yes");
    await save.answer();

    expect(save.post).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Thank you.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps Yes and No together, and no reason changes its icon when picked", async () => {
    const save = saves();
    show();
    expect(button("Yes").parentElement).toBe(button("No").parentElement);
    expect(button("Yes").parentElement).not.toContainElement(screen.getByText("Was this helpful?"));
    await press("No");
    await save.answer();
    const icons = () =>
      screen
        .getAllByRole("button", { pressed: false })
        .concat(screen.queryAllByRole("button", { pressed: true }))
        .filter((one) => one.querySelector("svg") && one.textContent!.length > 3)
        .map((one) => `${one.textContent}: ${one.querySelector("svg")!.innerHTML}`)
        .sort();
    const before = icons();
    expect(before).toHaveLength(4);
    expect(new Set(before.map((one) => one.split(": ")[1])).size).toBe(4);
    await press("Something is missing");
    expect(icons()).toEqual(before);
    await save.answer(503);
    expect(screen.getByRole("alert").querySelector("svg")).not.toBeNull();
  });

  it("shows the failure message when the browser cannot make a random id", async () => {
    const save = saves();
    vi.stubGlobal("crypto", {});
    show();
    await press("Yes");

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(save.post).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    // The row still works once it can.
    await press("Yes");
    await save.answer();
    expect(screen.getByText("Thank you.")).toBeVisible();
  });

  it("says so when there is no connection", async () => {
    vi.spyOn(api, "POST").mockRejectedValue(new TypeError("Failed to fetch"));
    show();
    await press("Yes");

    expect(screen.getByRole("alert")).toHaveTextContent(FAILED);
    expect(button("Yes")).toBeEnabled();
  });
});
