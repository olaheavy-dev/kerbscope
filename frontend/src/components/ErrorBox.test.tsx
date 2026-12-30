import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { ChatPage } from "@/components/chat/ChatPage";
import { FailedAnswer } from "@/components/chat/ChatCards";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const REFERENCE = "4bf92f3577b34da6a3ce929d0e0e4736";
const LIMIT =
  "You have reached today's limit for car checks. You can check more cars after midnight.";
const answers = vi.fn<typeof fetch>();

beforeEach(() => {
  answers.mockReset();
  vi.stubGlobal("fetch", answers);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const box = () => screen.getByLabelText<HTMLInputElement>(/number plate$/);
const type = (text: string) => {
  fireEvent.change(box(), { target: { value: text } });
  fireEvent.submit(box().closest("form")!);
};
const reply = (status: number, body: object) =>
  answers.mockImplementation(async () => Response.json(body, { status }));
const drawing = () => document.querySelector("[data-drawing]");

describe("the box for something that Kerbscope could not do", () => {
  it.each([
    [
      "a question",
      "Can I get my money back?",
      { traceId: REFERENCE },
      "Kerbscope could not answer just now.",
      "Your car checks are not affected.",
    ],
    [
      "a car check",
      "YP17 KRI",
      { traceId: REFERENCE },
      "We could not check this car just now.",
      "Try again in a few minutes.",
    ],
    [
      "a car check that DVLA does not answer",
      "YP17 KRI",
      {
        error: "DVLA is not answering at the moment. Try again in a few minutes.",
        title: "DVLA is not answering at the moment.",
        line: "Try again in a few minutes.",
      },
      "DVLA is not answering at the moment.",
      "Try again in a few minutes.",
    ],
  ])("has a title, a line and a drawing for %s", async (_, words, body, title, line) => {
    reply(503, body);
    render(<ChatPage />);
    type(words);
    const alert = await screen.findByRole("alert");
    // All of the words, once, and nothing else.
    expect(alert).toHaveTextContent(new RegExp(`^${title} ${line}$`));
    expect(within(alert).getByText(title)).toHaveClass("font-bold");
    expect(within(alert).getByText(line)).not.toHaveClass("font-bold");
    expect(alert.outerHTML).not.toContain("status-danger");
    expect(drawing()).toHaveAttribute("aria-hidden", "true");
    expect(alert).not.toContainElement(drawing() as HTMLElement);
    expect(screen.getByRole("button", { name: "Try again" })).toHaveClass("bg-cta-bg");
  });

  it("describes the number plate that it is about", async () => {
    reply(500, {});
    render(<ChatPage />);
    type("YP17 KRI");
    await screen.findByRole("alert");
    expect(box()).toHaveAccessibleDescription(
      "We could not check this car just now. Try again in a few minutes.",
    );
    expect(box()).toBeInvalid();
  });

  it("shows for a call that never arrives", async () => {
    answers.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<ChatPage />);
    type("Can I get my money back?");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not answer just now. Try again in a few minutes.",
    );
    expect(document.querySelector("[data-drawing] .stroke-scene-red")).not.toBeNull();
  });

  it("asks again once, and cannot be pressed while something else runs", () => {
    const onRetry = vi.fn();
    const failed = { title: "This answer stopped." };
    const { rerender } = render(<FailedAnswer failed={failed} busy={false} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
    rerender(<FailedAnswer failed={failed} busy onRetry={onRetry} />);
    expect(screen.getByRole("button", { name: "Try again" })).toBeDisabled();
  });
});

/** Only the broken-down car has this mark. */
const brokenDown = () => document.querySelector("[data-drawing] .stroke-scene-red");

describe("a message that is no failure of ours has no broken-down car", () => {
  it.each([
    ["a car check", "YP17 KRI", "vehicles/audit"],
    ["a question", "Can I get my money back?", "assistant/stream"],
  ])("the limit for the day, for %s: no button too", async (_, words) => {
    reply(429, { error: LIMIT });
    render(<ChatPage />);
    type(words);
    expect(await screen.findByRole("alert")).toHaveTextContent(LIMIT);
    expect(brokenDown()).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("the limit for the day at DVLA, which comes as a fault of the service", async () => {
    reply(503, { error: LIMIT, title: LIMIT, line: null });
    render(<ChatPage />);
    type("YP17 KRI");
    expect(await screen.findByRole("alert")).toHaveTextContent(LIMIT);
    expect(brokenDown()).toBeNull();
  });

  it("nothing was typed", async () => {
    reply(200, { plates: [] });
    render(<ChatPage />);
    await act(async () => fireEvent.submit(box().closest("form")!));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a number plate");
    expect(brokenDown()).toBeNull();
  });

  it.each([
    ["a plate that is not found", "ZZ99 ZZZ", 404, "We could not find that number plate."],
    ["too many questions", "Can I get my money back?", 429, "Wait a moment and try again."],
  ])("%s", async (_, words, status, error) => {
    reply(status, { error });
    render(<ChatPage />);
    type(words);
    expect(await screen.findByRole("alert")).toHaveTextContent(error);
    expect(brokenDown()).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });
});
