import { describe, expect, it } from "vitest";
import type { AgentRunResult } from "@/lib/vehicles/auditClient";
import { answerTitle, howItWasMade } from "./topics";

const result = (
  change: Partial<AgentRunResult> = {},
  reasonCode = "ai-chosen",
): AgentRunResult => ({
  runId: "1",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope UK Consumer Rights Specialist",
    toAgentId: "consumer-rights-specialist",
    intent: "uk-consumer-rights",
    reasonCode,
  },
  status: "Completed",
  summary: "",
  effectiveTools: [],
  toolReceipts: [
    { toolName: "verify_cra_eligibility", succeeded: true, summary: "", executedAt: "" },
    { toolName: "search_uk_knowledge", succeeded: false, summary: "", executedAt: "" },
  ],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
  synthesisMode: "llm-anthropic",
  modelId: "claude-haiku-4-5",
  ...change,
});

describe("howItWasMade", () => {
  it("says what the AI did and what code did", () => {
    expect(howItWasMade(result())).toEqual([
      "An AI read your question and chose the topic: Your rights.",
      "Dates for your buyer rights: done.",
      "Search of guidance and law: no result.",
      "An AI (claude-haiku-4-5) chose what to show. Kerbscope's code put the answer together from the records and sources, so no AI wrote any of it.",
    ]);
  });

  it("does not credit an AI that did nothing", () => {
    const steps = howItWasMade(
      result({ synthesisMode: "deterministic-fallback", modelId: null }, "topic-chosen"),
    );
    expect(steps[0]).toBe("Your button chose the topic: Your rights.");
    expect(steps.at(-1)).toBe(
      "Kerbscope's code put the answer together from the records and sources. No AI wrote or ordered it.",
    );
  });

  it("never shows a developer name, even for a check or a specialist it does not know", () => {
    const unknown = result({
      handoff: { ...result().handoff, toAgentId: "new-agent" },
      toolReceipts: [{ toolName: "new_tool", succeeded: true, summary: "", executedAt: "" }],
    });
    expect(answerTitle(unknown)).toBe("Answer");
    expect(howItWasMade(unknown).join(" ")).not.toMatch(/_|agent|specialist|verified/i);
  });
});
