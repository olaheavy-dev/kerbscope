import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AssistantAnswer } from "@/components/chat/ChatCards";
import { ChatPage } from "@/components/chat/ChatPage";
import { CompareForm } from "@/components/CompareForm";
import { api } from "@/lib/api/browser";
import { saveRating } from "@/lib/assistant/ratings";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";
import { limitOf } from "@/lib/vehicles/limits";

vi.mock("@/lib/api/browser", () => import("@/lib/api/browserForTests"));

const BUSY = "You have asked a lot in a short time. Wait a moment and try again.";
const CHECKS =
  "You have reached today's limit for car checks. You can check more cars after midnight.";
const RATINGS =
  "You have reached today's limit for ratings. You can rate more answers after midnight.";

/** What the API says over a limit (backend VisitorLimits.cs). */
const refusal = (error: string) =>
  Response.json({ error }, { status: 429, headers: { "retry-after": "60" } });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const box = () => screen.getByLabelText<HTMLInputElement>(/number plate$/);

/** Nothing is wrong with the car, the plate or the question. */
const expectNothingRed = () => {
  const card = document.querySelector("[data-drawing]")!.parentElement!;
  expect(card.querySelector("[class*=status-danger], [class*=status-warning]")).toBeNull();
  // The mark of the broken-down car, which is only for what Kerbscope could not do.
  expect(card.querySelector("[class*=scene-red]")).toBeNull();
};

describe("what a person sees over a limit", () => {
  it("shows it under the car box, and keeps the number plate", async () => {
    vi.stubGlobal("fetch", async () => refusal(CHECKS));
    render(<ChatPage />);

    fireEvent.change(box(), { target: { value: "YP17 KRI" } });
    fireEvent.click(screen.getByRole("button", { name: "Check" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(CHECKS);
    expect(box()).toHaveValue("YP17 KRI");
    // The plate is not wrong.
    expect(box()).not.toHaveAttribute("aria-invalid");
    expect(box()).toHaveAccessibleDescription(CHECKS);
    // Another try cannot work before midnight.
    expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
    expectNothingRed();
  });

  it("offers no other try for a question over the limit of the day", async () => {
    vi.stubGlobal("fetch", async () => refusal(CHECKS));
    render(<ChatPage />);

    fireEvent.change(box(), { target: { value: "Can I get my money back?" } });
    fireEvent.submit(box().closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(CHECKS);
    expect(screen.queryByRole("button", { name: /^Try again/ })).toBeNull();
  });

  it("knows every limit by the words of the API, in two parts that lose no word", () => {
    const words = ["Core/Interfaces/ProviderException.cs", "Api/VisitorLimits.cs"]
      .map((file) => readFileSync(join(process.cwd(), "../backend/src/Kerbscope." + file), "utf8"))
      .flatMap((code) => code.match(/"[^"\n]*(?:after midnight|in a short time)[^"\n]*"/g) ?? [])
      .map((text) => text.slice(1, -1));
    expect(words.toSorted()).toEqual([BUSY, CHECKS, RATINGS].toSorted());
    for (const text of words) {
      const { kind, title, line } = limitOf(text)!;
      expect(`${title} ${line}`).toBe(text);
      expect(kind).toBe(text === BUSY ? "busy" : "daily");
    }
  });

  it("keeps what our own page wrote after the limit", () => {
    const more = "The letter has only the number plate, so check it.";
    expect(limitOf(`${CHECKS} ${more}`)?.line).toBe(
      `You can check more cars after midnight. ${more}`,
    );
  });

  it("knows a new limit of the day too, and nothing else is a limit", () => {
    const text = "You have reached today's limit for letters. Come back tomorrow.";
    expect(limitOf(text)).toEqual({ kind: "daily", title: text });
    expect(limitOf("We cannot check this car just yet. Wait a few seconds, then try again.")).toBe(
      null,
    );
    expect(limitOf("")).toBeNull();
  });

  it("shows it in the chat, under the question that stays there", async () => {
    vi.stubGlobal("fetch", async () => refusal(BUSY));
    render(<ChatPage />);

    fireEvent.change(box(), { target: { value: "Can I get my money back?" } });
    fireEvent.submit(box().closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent(BUSY);
    expect(screen.getByText("Can I get my money back?")).toBeVisible();
    expect(screen.getByRole("button", { name: /^Try again/ })).toBeEnabled();
    expectNothingRed();
  });

  it("shows it in the comparison, and keeps both number plates", async () => {
    vi.stubGlobal("fetch", async () => refusal(CHECKS));
    render(<CompareForm samplePlates={[]} onCompared={() => {}} />);
    const [first, second] = screen.getAllByRole("textbox");

    fireEvent.change(first!, { target: { value: "YP17KRI" } });
    fireEvent.change(second!, { target: { value: "LD21VWI" } });
    fireEvent.click(screen.getByRole("button", { name: /^Compare/ }));

    // It is about the person, so it stands once for both cars.
    expect(await screen.findAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(CHECKS);
    expect(first).toHaveAccessibleDescription(CHECKS);
    expect(second).toHaveAccessibleDescription(CHECKS);
    expect(first).toHaveValue("YP17KRI");
    expect(second).toHaveValue("LD21VWI");
    // The plates are not wrong, so nothing about them is red.
    for (const box of screen.getAllByRole("textbox", { name: /number plate/i })) {
      expect(box).not.toHaveAttribute("aria-invalid");
      expect(box.parentElement).not.toHaveClass("border-status-danger");
    }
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
