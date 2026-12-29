import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { ChatPage } from "@/components/chat/ChatPage";
import { CompareForm } from "@/components/CompareForm";
import { api } from "@/lib/api/browser";
import { saveRating } from "@/lib/assistant/ratings";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";

const BUSY = "You have asked a lot in a short time. Wait a moment and try again.";
const CHECKS = "You have reached today's limit for car checks. It starts again at midnight.";
const RATINGS = "You have reached today's limit for ratings. It starts again at midnight.";

/** What the API says over a limit (backend VisitorLimits.cs). */
const refusal = (error: string) =>
  Response.json({ error }, { status: 429, headers: { "retry-after": "60" } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const box = () => screen.getByLabelText<HTMLInputElement>(/number plate$/);

describe("what a person sees over a limit", () => {
  it("shows it under the car box, and keeps the number plate", async () => {
    vi.stubGlobal("fetch", async () => refusal(CHECKS));
    render(<ChatPage />);

    fireEvent.change(box(), { target: { value: "YP17 KRI" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(CHECKS);
    expect(box()).toHaveValue("YP17 KRI");
  });

  it("shows it in the chat, under the question that stays there", async () => {
    vi.stubGlobal("fetch", async () => refusal(BUSY));
    render(<ChatPage />);

    fireEvent.change(box(), { target: { value: "Can I get my money back?" } });
    fireEvent.submit(box().closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(BUSY);
    expect(screen.getByText("Can I get my money back?")).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
  });

  it("shows it in the comparison, and keeps both number plates", async () => {
    vi.stubGlobal("fetch", async () => refusal(CHECKS));
    render(<CompareForm samplePlates={[]} onCompared={() => {}} />);
    const [first, second] = screen.getAllByRole("textbox");

    fireEvent.change(first!, { target: { value: "YP17KRI" } });
    fireEvent.change(second!, { target: { value: "LD21VWI" } });
    fireEvent.click(screen.getByRole("button", { name: /^Compare/ }));

    expect(await screen.findAllByText(CHECKS)).toHaveLength(2);
    expect(first).toHaveValue("YP17KRI");
    expect(second).toHaveValue("LD21VWI");
  });

  it("shows it under an answer that was rated", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: RATINGS },
      response: refusal(RATINGS),
    } as never);
    const result = {
      runId: "run-1",
      handoff: { toAgentId: "mot-history-analyst" },
      status: "Completed",
      summary: "MOT status Valid.",
      effectiveTools: [],
      toolReceipts: [],
      citations: [],
      events: [],
      draftLetter: null,
    } as unknown as AgentRunResult;
    render(
      <AssistantAnswer
        question="Is it safe?"
        result={result}
        busy={false}
        onChoose={() => {}}
        onRetry={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Yes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(RATINGS);
    expect(screen.getByRole("button", { name: "Yes" })).toBeEnabled();
  });

  // The cap on everybody's ratings together is also a 429, without a time to wait.
  it("keeps the usual words for a rating that could not be saved for another reason", async () => {
    vi.spyOn(api, "POST").mockResolvedValue({
      error: { error: "We could not save that." },
      response: Response.json({}, { status: 429 }),
    } as never);

    expect(
      await saveRating({ id: "1", topic: "t", factIds: [], isHelpful: true, reasons: [] }),
    ).toEqual({ isSaved: false });
  });
});
